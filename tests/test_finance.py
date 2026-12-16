"""Reference fixtures for the standalone, in-browser finance engine."""

import copy
import json
import unittest

from engine.finance import analyze, ask


class FinanceTests(unittest.TestCase):
    def test_explicit_historical_periods_do_not_fall_back_to_all_rows(self):
        rows = [dict(date="2024-01-02", revenue=17), dict(date="2025-01-02", revenue=20),
                dict(date="2025-03-04", revenue=7), dict(date="2025-04-20", revenue=84)]
        self.assertIn("is 27", ask(rows, "Revenue in Q1 2025")["answer"])
        self.assertIn("is 20", ask(rows, "Revenue in January 2025")["answer"])
        self.assertIn("is 7", ask(rows, "Revenue on 2025-03-04")["answer"])
        self.assertIn("No usable", ask(rows, "Revenue for 2023")["answer"])
        self.assertIn("filters", ask(rows, "Spend from 2023 to 2025")["answer"])

    def test_budget_variance_is_not_the_statistical_variance(self):
        rows = [dict(expense=10, budget=13), dict(expense=30, budget=22)]
        self.assertIn("is 5", ask(rows, "Budget variance")["answer"])
        self.assertIn("is 100", ask(rows, "Variance of expense")["answer"])

    def test_currency_cancellation_does_not_create_false_budget_risk(self):
        report = analyze([dict(expense=.1, budget=.3), dict(expense=.2)])
        self.assertEqual(report["totals"]["budget_variance"], 0)
        self.assertNotIn("margin", analyze([dict(revenue=v, expense=2)
                                            for v in (.1, .2, -.3)])["totals"])

    def test_mixed_reported_and_derived_profit_reconciles(self):
        rows = [dict(profit=30, revenue=100, expense=60, region="A"),
                dict(revenue=80, expense=60, region="B")]
        report = analyze(rows)
        self.assertEqual(report["totals"]["profit"], 50)
        self.assertEqual(sum(g["profit"] for g in report["breakdowns"]["region"]), 50)
        self.assertTrue(any("derived" in warning for warning in report["warnings"]))

    def test_skewed_values_use_a_wider_upper_scale(self):
        rows = [dict(amount=x) for x in [5, 6, 7, 7, 8, 8, 9, 10, 11, 20, 21, 22, 24, 26, 99]]
        self.assertEqual([p["value"] for p in analyze(rows)["anomalies"]], [99])

    def test_change_analysis_does_not_assume_direction_or_causality(self):
        rows = [dict(date=f"2025-0{month}-01", revenue=amount, source=group)
                for month, amount, group in [(3, 50, "Store"), (3, 50, "Web"),
                                             (4, 50, "Store"), (4, 75, "Web")]]
        result = ask(rows, "Why did revenue decrease this month?")
        self.assertIn("25.00% increase", result["answer"])
        self.assertIn("Web", result["answer"])
        self.assertEqual(ask(rows, "Compare quarters")["chart"][0]["label"], "2025-Q1")
        self.assertEqual(ask(rows, "Compare financial performance across quarters.")["chart"][1]["value"], 125)

    def test_quarterly_projection_can_sum_months_when_quarter_history_is_short(self):
        rows = [dict(date=f"2025-0{m}-01", revenue=m * 10) for m in range(1, 8)]
        answer = ask(rows, "What is the projected revenue for the next quarter?")
        self.assertIn("330", answer["answer"])
        self.assertEqual(answer["chart"][0]["label"], "2025-10")
        self.assertEqual(ask(rows, "Forecast revenue")["chart"][0]["value"], 80)
        self.assertIn("six consecutive", ask(rows[:4], "Forecast revenue")["answer"])

    def test_copilot_ranking_and_spend_review(self):
        rows = [dict(department="Marketing", expense=70, revenue=i, source=str(i))
                for i in range(7)]
        rows.append(dict(department="Product", expense=100))
        self.assertIn("Marketing", ask(rows, "Which department has the highest expenditure?")["answer"])
        chart = ask(rows, "Show expense by department")["chart"]
        self.assertEqual(chart[0], {"label": "Marketing", "value": 490})
        top = ask(rows, "What are my top five revenue sources?")
        self.assertEqual([r["value"] for r in top["chart"]], [6, 5, 4, 3, 2])
        self.assertIn("490", ask(rows, "Where can the company reduce expenses?")["answer"])
        self.assertIn("No region", ask(rows, "Revenue by region")["answer"])

    def test_copilot_transaction_lookup_stays_grounded(self):
        rows = [{"amount": x} for x in [9, 10, 900, 12, 13, 12, 11, 13, 13, 11]]
        answer = ask(rows, "Identify unusual transactions.")
        self.assertEqual(answer["table"][0]["Row"], 3)
        self.assertEqual(answer["table"][0]["Amount"], 900)
        self.assertIn("No reported", ask(rows[:2], "Find anomalies")["answer"])

    def test_copilot_summary_stats_and_missing_metrics(self):
        rows = [dict(revenue=20), dict(revenue=40), dict(revenue=60)]
        self.assertIn("120", ask(rows, "Summarize this dataset")["answer"])
        self.assertIn("40", ask(rows, "What is average revenue?")["answer"])
        self.assertIn("unavailable", ask(rows, "What is gross profit?")["answer"])
        self.assertNotIn("table", ask(rows, "unrelated question"))
        self.assertIn("No usable", ask([], "summary")["answer"])

    def test_forecast_tracks_linear_trend_and_rolls_into_new_year(self):
        rows = [dict(date=f"2025-{t+7:02}-01", revenue=100+t*5, expense=50,
                     inflow=5*t, outflow=10) for t in range(6)]
        forecast = analyze(rows)["forecast"]
        self.assertEqual(forecast["revenue"][0],
                         dict(period="2026-01", value=130, low=130, high=130))
        self.assertEqual(forecast["profit"][2]["value"], 90)
        self.assertEqual(forecast["cash_flow"][0]["value"], 20)
        self.assertEqual(analyze(rows[:5])["forecast"], {})
        self.assertEqual(analyze(rows, "quarter")["forecast"], {})

    def test_prediction_ranges_widen_and_gaps_break_the_run(self):
        rows = [dict(date=f"2025-{m:02}-01", revenue=m + m % 2, expense=2)
                for m in range(1, 11)]
        del rows[2]["expense"]
        del rows[6]["revenue"]
        forecast = analyze(rows)["forecast"]
        self.assertIn("expense", forecast)
        self.assertNotIn("revenue", forecast)
        rows[6]["revenue"] = 7
        points = analyze(rows)["forecast"]["revenue"]
        widths = [p["high"] - p["low"] for p in points]
        self.assertLess(widths[0], widths[-1])
        self.assertTrue(all(p["low"] < p["value"] < p["high"] for p in points))

    def test_only_correlates_paired_observations(self):
        rows = [dict(revenue=i, expense=10 - i) for i in range(9)] + [dict(expense=1000)]
        found = [i for i in analyze(rows)["insights"] if "correlation" in i["title"]]
        self.assertIn("-1.00 across 9", found[0]["evidence"])
        self.assertFalse(any("correlation" in i["title"] for i in analyze(rows[:6])["insights"]))

    def test_seasonality_requires_two_complete_cycles_beyond_linear_growth(self):
        rows = [dict(date=f"{2024 + t // 12}-{t % 12 + 1:02}-01",
                     revenue=100 + 2*t + (50 if t % 12 == 5 else 0))
                for t in range(24)]
        def has_pattern(data):
            return any("seasonality" in i["title"] for i in analyze(data)["insights"])
        self.assertTrue(has_pattern(rows))
        self.assertFalse(has_pattern(rows[1:]))
        self.assertFalse(has_pattern([{**row, "revenue": i} for i, row in enumerate(rows)]))

    def test_summary_and_risk_statements_have_a_calculation(self):
        rows = [dict(revenue=100, expense=50, budget=55, department="A",
                     date="2025-04-01", inflow=120, outflow=180),
                dict(revenue=80, expense=90, budget=80, department="B", date="2025-05-01")]
        report = analyze(rows)
        self.assertIn("revenue 180", report["summary"])
        findings = report["insights"]
        self.assertTrue(all(entry["evidence"] for entry in findings))
        self.assertIn("fell 20.0%", findings[0]["title"])
        self.assertTrue(any("over budget" in entry["title"] for entry in findings))
        self.assertTrue(any("-60" in entry["detail"] for entry in findings))
        self.assertTrue(any("B had a -12.5%" in entry["detail"] for entry in findings))
        self.assertNotIn("profit", analyze([])["summary"])

    def test_anomalies_use_filtered_row_offsets_and_reported_fields(self):
        values = [8, 10, 10, 9, 11, 12, 9, 10, 100]
        rows = [{}] + [dict(expense=n, revenue=30) for n in values]
        hits = analyze(rows)["anomalies"]
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["index"], 9)
        self.assertEqual(hits[0]["metric"], "expense")
        self.assertGreater(hits[0]["score"], 3.5)

    def test_flat_series_and_small_samples(self):
        rows = [dict(value=100)] * 7
        self.assertFalse(analyze(rows)["anomalies"])
        self.assertFalse(analyze(rows * 2)["anomalies"])
        self.assertEqual(analyze(rows + [dict(value=-800)])["anomalies"][0]["index"], 7)

    def test_breakdowns_preserve_blank_dimensions_and_weigh_ratios(self):
        rows = [dict(source=" Web ", revenue=100, expense=70),
                dict(source="Web", revenue=200, expense=80),
                dict(revenue=100, expense=10)]
        result = analyze(rows)
        sources = result["breakdowns"]["source"]
        self.assertEqual(sources[0]["margin"], 50)
        self.assertEqual(sources[0]["count"], 2)
        self.assertEqual(sources[1]["label"], "Unassigned")
        self.assertEqual(result["breakdowns"]["category"], [])
        self.assertTrue(any("75.0%" in entry["detail"] for entry in result["insights"]))

    def test_unknowns_do_not_merge_with_literal_unassigned(self):
        result = analyze([dict(department="Unassigned", value=12), dict(value=6)])
        self.assertEqual(len(result["breakdowns"]["department"]), 2)

    def test_calendar_boundaries_and_explicit_date_gaps(self):
        rows = [{"date": d, "value": n} for d, n in [
            ("2024-02-29", 4), ("2023-12-27", 2), ("2024-02-28", 1),
            ("2023-02-29", 17), ("", 1)]]
        report = analyze(rows)
        self.assertEqual(report["periods"], [{"period": "2023-12", "value": 2},
                                             {"period": "2024-02", "value": 5}])
        self.assertEqual(report["totals"]["value"], 25)
        self.assertEqual(report["changes"], {})
        self.assertEqual(analyze(rows, "quarter")["periods"][-1]["period"], "2024-Q1")
        self.assertEqual(analyze(rows, "year")["changes"]["value"], 150)

    def test_negative_base_and_zero_denominator(self):
        rows = [dict(date="2023-12-31", profit=-40, revenue=0),
                dict(date="2024-01-01", profit=-20, revenue=100)]
        self.assertEqual(analyze(rows)["changes"], {"profit": 50})

    def test_population_statistics_count_only_valid_observations(self):
        data = [{"revenue": v} for v in [1, 2, 3, 4, None]]
        data[0]["expense"] = 3
        stats = analyze(data)["stats"]
        self.assertEqual(stats["revenue"], {
            "mean": 2.5, "median": 2.5, "variance": 1.25, "stddev": 1.25**.5,
            "count": 4, "min": 1, "max": 4,
        })
        self.assertEqual(stats["profit"]["mean"], -2)
        self.assertEqual(stats["profit"]["count"], 1)
        self.assertEqual(stats["profit"]["stddev"], 0)

    def test_aggregate_ratios_are_weighted_and_reported_profit_wins(self):
        rows = [dict(revenue=100, expense=70, budget=72, profit=25, investment=100),
                dict(revenue=900, expense=195, budget=150, profit=675, investment=100)]
        totals = analyze(rows)["totals"]
        self.assertEqual(totals["margin"], 70)
        self.assertEqual(totals["expense_ratio"], 26.5)
        self.assertEqual(totals["roi"], 350)
        self.assertEqual(totals["budget_variance"], 43)
        self.assertNotIn("cash_flow", totals)

    def test_derived_measures_only_with_evidence(self):
        row = dict(revenue=120, expense=75, cogs=30, inflow=45, outflow=90)
        totals = analyze([row])["totals"]
        self.assertEqual(totals["cash_flow"], -45)
        self.assertEqual(totals["profit"], 45)
        self.assertEqual(totals["gross_profit"], 90)
        self.assertEqual(totals["gross_margin"], 75)
        self.assertNotIn("margin", analyze([{"revenue": 0, "expense": 20}])["totals"])
        self.assertNotIn("profit", analyze([{"revenue": 20, "opex": 10}])["totals"])

    def test_additive_totals_and_input_integrity(self):
        rows = [{"expense": 15.25}, {"expense": -0.25, "budget": 0, "units": 7}]
        pristine = copy.deepcopy(rows)
        self.assertEqual(analyze(rows)["totals"], {"expense": 15, "budget": 0,
                                                   "budget_variance": 15})
        self.assertEqual(pristine, rows)

    def test_missing_and_invalid_cells_are_never_zeroed(self):
        self.assertFalse(analyze([])["totals"])
        report = analyze([None, {"revenue": None, "profit": "N/A", "expense": True},
                          {"amount": float("inf"), "value": float("nan")},
                          {"value": 1e308}, {"value": 4}])
        self.assertEqual(report["totals"], {"value": 4})
        self.assertTrue(report["warnings"])
        json.dumps(report, allow_nan=False)
