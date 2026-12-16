"""Reference fixtures for the standalone, in-browser finance engine."""

import copy
import json
import unittest

from engine.finance import analyze


class FinanceTests(unittest.TestCase):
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
