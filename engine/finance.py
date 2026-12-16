"""Local financial analysis for CPython and the browser's Python worker.

Rows must already be normalized and restricted to one currency by the caller.
Anything outside the metric allowlist is treated as a label, never as code.
"""

import math
import re
from decimal import Decimal
from statistics import median
from datetime import date
from collections import defaultdict

METRICS = (
    "revenue", "expense", "profit", "cogs", "inflow", "outflow", "budget",
    "payable", "receivable", "investment", "opex", "gross_profit", "amount", "value",
)


DIMENSIONS = ("category", "department", "region", "source", "city")


def _number(value):
    # Guard strict JSON output and keep headroom for second-order statistics.
    return (type(value) in (int, float) and abs(value) <= 1e100
            and (value == 0 or abs(value) >= 1e-50))


def _clean(rows):
    clean = []
    ignored = 0
    for row in rows:
        if not isinstance(row, dict):
            clean.append({})
            ignored += 1
            continue
        copy = {}
        for name, value in row.items():
            if name in METRICS:
                if _number(value):
                    copy[name] = value
                elif value is not None:
                    ignored += 1
            elif name in DIMENSIONS and isinstance(value, (str, int, float)):
                label = str(value).strip()
                if label:
                    copy[name] = label
        raw_date = row.get("date")
        if isinstance(raw_date, str) and len(raw_date) == 10:
            try:
                parsed = date.fromisoformat(raw_date)
                if parsed.isoformat() == raw_date:
                    copy["date"] = parsed
            except ValueError:
                pass
        clean.append(copy)
    return clean, ignored


PERCENT = ("margin", "gross_margin", "roi", "expense_ratio")


def _sum(values):
    """Avoid artificial cents and false nonzero bases after floating-point cancellation."""
    if all(type(item) is int for item in values):
        return sum(values)
    return float(sum((Decimal(str(item)) for item in values), Decimal(0)))


def _derive(values):
    """Use ratios of sums. Reported profit figures take precedence."""
    amounts = dict(values)
    for result, left, right in (
        ("profit", "revenue", "expense"),
        ("gross_profit", "revenue", "cogs"),
        ("cash_flow", "inflow", "outflow"),
        ("budget_variance", "expense", "budget"),
    ):
        if result not in amounts and left in amounts and right in amounts:
            amounts[result] = _sum([amounts[left], -amounts[right]])

    for result, numerator, denominator in (
        ("margin", "profit", "revenue"),
        ("gross_margin", "gross_profit", "revenue"),
        ("roi", "profit", "investment"),
        ("expense_ratio", "expense", "revenue"),
    ):
        if numerator in amounts and amounts.get(denominator):
            ratio = 100 * amounts[numerator] / amounts[denominator]
            if _number(ratio):
                amounts[result] = ratio
    return amounts


def _totals(rows):
    columns = {}
    for row in rows:
        for key, value in row.items():
            if key in METRICS:
                columns.setdefault(key, []).append(value)
    # Preserve reported results. Reconstruct only full rows where the result is
    # missing but both components are available, to keep subtotals additive.
    for k, costs in (("profit", "expense"), ("gross_profit", "cogs")):
        if k in columns and len(columns[k]) < len(rows):
            columns[k].extend(_sum([r["revenue"], -r[costs]]) for r in rows
                              if k not in r and "revenue" in r and costs in r)
    return _derive({k: _sum(columns[k]) for k in METRICS if k in columns})


def _outliers(metric, pairs, center):
    """Allow a wider scale on the longer side of a skewed distribution."""
    if len(pairs) < 8:
        return []
    deviations = [abs(value - center) for _, value in pairs]
    scale = median(deviations) / .67448975
    if not scale:
        scale = math.fsum(deviations) / len(pairs) / .79788456
    if not scale:
        return []
    low_scale = max(scale, median(center - v for _, v in pairs if v <= center) / .67448975)
    high_scale = max(scale, median(v - center for _, v in pairs if v >= center) / .67448975)
    hits = []
    for index, value in pairs:
        distance = abs(value - center) / (low_scale if value < center else high_scale)
        if distance > 3.5:
            hits.append({"index": index, "metric": metric, "value": value, "score": distance})
    return hits


def _statistics(rows):
    """Population measures over reported row values, with per-column counts."""
    series = {}
    for row in rows:
        for name, amount in _derive({k: v for k, v in row.items() if k in METRICS}).items():
            series.setdefault(name, []).append(amount)
    stats, anomalies = {}, []
    for key, data in series.items():
        mean = math.fsum(data) / len(data)
        variance = math.fsum((v - mean)**2 for v in data) / len(data)
        stats[key] = {
            "count": len(data), "min": min(data), "max": max(data),
            "mean": mean, "median": median(data), "variance": variance,
            "stddev": math.sqrt(variance),
        }
        if key in METRICS and len(data) >= 8:
            observed = [(i, row[key]) for i, row in enumerate(rows) if key in row]
            if observed:
                center = stats[key]["median"] if len(observed) == len(data) else median(v for _, v in observed)
                anomalies.extend(_outliers(key, observed, center))
    anomalies.sort(key=lambda item: item["score"], reverse=True)
    return stats, anomalies


GRAINS = {"year": 1, "quarter": 4, "month": 12}


def _period_id(day, grain):
    steps = GRAINS[grain]
    return day.year * steps + (day.month - 1) * steps // 12


def _label(key, grain):
    year, offset = divmod(key, GRAINS[grain])
    return {
        "year": f"{year:04d}",
        "quarter": f"{year:04d}-Q{offset + 1}",
        "month": f"{year:04d}-{offset + 1:02d}",
    }[grain]


def _timeline(rows, grain):
    by_period = defaultdict(list)
    for row in rows:
        if "date" in row:
            by_period[_period_id(row["date"], grain)].append(row)
    keys = sorted(by_period)
    periods = [{"period": _label(key, grain), **_totals(by_period[key])} for key in keys]
    changes = {}
    if len(keys) >= 2 and keys[-1] - keys[-2] == 1:
        previous, current = periods[-2:]
        for metric, value in current.items():
            base = previous.get(metric)
            if metric != "period" and base:
                delta = (value - base) / abs(base) * 100
                if math.isfinite(delta):
                    changes[metric] = delta
    return keys, periods, changes


def _breakdowns(rows):
    result = {}
    for dimension in DIMENSIONS:
        groups = defaultdict(list)
        for row in rows:
            groups[row.get(dimension)].append(row)
        if not any(groups):
            result[dimension] = []
            continue
        missing = "Unassigned"
        while missing in groups:
            missing += " (blank)"
        result[dimension] = [
            {"label": label or missing, "count": len(items), **_totals(items)}
            for label, items in groups.items()
        ]
    return result


def _name(metric):
    return {"roi": "ROI", "cogs": "Cost of goods sold", "opex": "Operating expenses",
            "cash_flow": "Net cash flow"}.get(metric, metric.replace("_", " ").capitalize())


def _fmt(value, metric=None):
    number = f"{value:,.2f}".rstrip("0").rstrip(".")
    if value and abs(value) < .005:
        number = f"{value:.3g}"
    return number + ("%" if metric in PERCENT else "")


def _rank(groups, metric, descending=True):
    return sorted((g for g in groups if metric in g),
                  key=lambda g: g[metric], reverse=descending)


def _insight(title, detail, evidence, kind="neutral"):
    return {"title": title, "detail": detail, "evidence": evidence, "kind": kind}


def _drivers(totals, breakdowns):
    for metric, order in (
        ("revenue", ("source", "category", "region", "department")),
        ("expense", ("department", "category", "region", "source")),
    ):
        if totals.get(metric, 0) <= 0:
            continue
        for dimension in order:
            groups = _rank(breakdowns[dimension], metric)
            if len(groups) < 2 or groups[-1][metric] < 0:
                continue
            top = groups[0]
            share = top[metric] / totals[metric] * 100
            action = ("Review its largest recurring charges for potential savings."
                      if metric == "expense" else "Review exposure to this concentration."
                      if share > 50 else "Compare its mix with lower-ranked groups.")
            yield _insight(
                f"{_name(metric)} by {dimension}",
                f"{top['label']} accounts for {share:.1f}% of {metric}. {action}",
                f"{_fmt(top[metric])} divided by {_fmt(totals[metric])} in total {metric}, "
                f"across {len(groups)} groups.",
            )
            break


PRIORITY = (
    "revenue", "expense", "profit", "cash_flow", "gross_profit", "inflow",
    "outflow", "amount", "value", "opex", "cogs", "budget", "receivable",
    "payable", "investment",
)
COSTS = ("expense", "opex", "cogs", "outflow", "payable")


def _summary(totals, count, periods):
    if not totals:
        return "No usable financial measures in this selection."
    featured = [k for k in PRIORITY if k in totals][:3]
    figures = ", ".join(f"{_name(k).lower()} {_fmt(totals[k])}" for k in featured)
    summary = f"Across {count:,} filtered {'row' if count == 1 else 'rows'}, {figures}."
    if "margin" in totals:
        summary += f" Net margin was {_fmt(totals['margin'], 'margin')}."
    if periods:
        summary += f" Dated entries span {periods[0]['period']} to {periods[-1]['period']}."
    return summary


def _performance(totals, periods, changes, breakdowns):
    for k in (m for m in PRIORITY if m in changes and abs(changes[m]) >= .05):
        previous, current = periods[-2:]
        up = changes[k] > 0
        tone = "positive" if up != (k in COSTS) else "negative"
        if k not in ("revenue", "profit", "cash_flow", "gross_profit") + COSTS:
            tone = "neutral"
        yield _insight(
            f"{_name(k)} {'rose' if up else 'fell'} {abs(changes[k]):.1f}%",
            f"{_fmt(previous[k])} in {previous['period']} became "
            f"{_fmt(current[k])} in {current['period']}.",
            "Difference divided by the absolute prior total. Check both periods for partial data.",
            tone,
        )
        break

    if "budget_variance" in totals:
        diff = totals["budget_variance"]
        direction = "over" if diff > 0 else "under" if diff < 0 else "on"
        yield _insight(
            f"Spending is {direction} budget",
            f"Actual expenses total {_fmt(totals['expense'])} against {_fmt(totals['budget'])} planned.",
            f"Reported expenses minus budget equals {_fmt(diff)}.",
            "negative" if diff > 0 else "positive",
        )
    if totals.get("cash_flow", 0) < 0:
        yield _insight(
            "Cash outflow exceeds inflow",
            f"Net cash flow is {_fmt(totals['cash_flow'])}. Check payment and collection timing.",
            f"Inflows of {_fmt(totals['inflow'])} less outflows of {_fmt(totals['outflow'])}.",
            "negative",
        )

    for dimension in ("department", "region", "category", "source"):
        groups = _rank(breakdowns[dimension], "margin", False)
        eligible = [g for g in groups if g["revenue"] > 0]
        if len(eligible) < 2:
            continue
        weakest = eligible[0]
        if weakest["margin"] >= eligible[-1]["margin"]:
            continue
        yield _insight(
            f"Lowest margin by {dimension}",
            f"{weakest['label']} had a {_fmt(weakest['margin'], 'margin')} margin. "
            "Compare its costs and prices with the other groups.",
            f"Profit of {_fmt(weakest['profit'])} divided by {_fmt(weakest['revenue'])} in revenue, "
            f"ranked among {len(eligible)} groups with positive revenue.",
            "negative" if weakest["margin"] < 0 else "neutral",
        )
        break


def _pearson(pairs):
    """Pearson correlation on paired observations, never on imputed zeros."""
    if len(pairs) < 4:
        return None
    xs, ys = zip(*pairs)
    x_mean, y_mean = math.fsum(xs) / len(xs), math.fsum(ys) / len(ys)
    dx, dy = [x - x_mean for x in xs], [y - y_mean for y in ys]
    x_norm, y_norm = math.hypot(*dx), math.hypot(*dy)
    if not x_norm or not y_norm:
        return None
    return math.fsum((x / x_norm) * (y / y_norm) for x, y in zip(dx, dy))


def _correlations(rows, totals):
    candidates = []
    for x, y in (("revenue", "expense"), ("inflow", "outflow"),
                 ("revenue", "cogs"), ("revenue", "opex"), ("budget", "expense"),
                 ("revenue", "inflow"), ("expense", "outflow")):
        if x not in totals or y not in totals:
            continue
        pairs = [(row[x], row[y]) for row in rows if x in row and y in row]
        if len(pairs) < 8:
            continue
        r = _pearson(pairs)
        if r is not None and abs(r) >= .7:
            candidates.append((abs(r), x, y, r, len(pairs)))
    if candidates:
        _, x, y, r, n = max(candidates)
        direction = "together" if r > 0 else "in opposite directions"
        yield _insight(
            "Strong correlation",
            f"{_name(x)} and {_name(y).lower()} tended to move {direction}. "
            "This association does not establish a cause.",
            f"Pearson correlation {r:.2f} across {n:,} paired rows. Reporting threshold |r| ≥ 0.70.",
        )


def _trailing(keys, periods, metric):
    """Only the latest consecutive run can support a forward estimate."""
    start = len(keys)
    while start and metric in periods[start - 1]:
        if start < len(keys) and keys[start] - keys[start - 1] != 1:
            break
        start -= 1
    return [period[metric] for period in periods[start:]]


def _trend(values):
    n = len(values)
    mid = (n - 1) / 2
    mean = math.fsum(values) / n
    spread = math.fsum((x - mid)**2 for x in range(n))
    slope = math.fsum((x - mid) * (v - mean) for x, v in enumerate(values)) / spread
    residuals = [v - (mean + slope * (x - mid)) for x, v in enumerate(values)]
    return mean, slope, spread, residuals


def _seasonality(keys, periods, grain):
    lag = GRAINS[grain]
    if lag == 1:
        return
    for metric in ("revenue", "expense", "cash_flow", "profit"):
        values = _trailing(keys, periods, metric)
        if len(values) < lag * 2:
            continue
        _, _, _, residuals = _trend(values)
        if max(map(abs, residuals)) <= max(map(abs, values)) * 1e-8:
            continue
        r = _pearson(list(zip(residuals, residuals[lag:])))
        if r is not None and r >= .7:
            yield _insight(
                "Possible annual seasonality",
                f"{_name(metric)} shows a repeating pattern after removing a linear trend. "
                "Check how the same periods compare across years.",
                f"Correlation of {r:.2f} at a lag of {lag} {grain}s "
                f"over {len(values)} consecutive observations. Threshold 0.70.",
            )
            break


FORECASTABLE = ("revenue", "expense", "profit", "cash_flow", "inflow", "outflow")
ASSUMPTIONS = (
    "A straight line fitted to at least six consecutive period totals extends the recent "
    "trend. Each series ends at the latest dated period. Ranges use ±2 prediction standard "
    "errors with stable, independent residuals. No seasonal adjustment or external factors. "
    "Partial periods can distort results. These scenarios are estimates, not guarantees."
)


def _forecast(keys, periods, grain, horizon=3):
    if len(keys) < 6:
        return {}
    projections = {}
    for metric in FORECASTABLE:
        values = _trailing(keys, periods, metric)
        n = len(values)
        if n < 6:
            continue
        mean, slope, spread, residuals = _trend(values)
        residual_std = math.sqrt(math.fsum(v*v for v in residuals) / (n - 2))
        points = []
        for step in range(1, horizon + 1):
            centered = (n - 1) / 2 + step
            expected = mean + slope * centered
            half_width = 2 * residual_std * math.sqrt(1 + 1/n + centered**2 / spread)
            points.append({
                "period": _label(keys[-1] + step, grain),
                "value": expected, "low": expected - half_width, "high": expected + half_width,
            })
        projections[metric] = points
    return projections


def analyze(rows, grain="month"):
    """Return a JSON-safe report without mutating the source records."""
    rows, ignored = _clean(rows)
    warnings = []
    if ignored:
        warnings.append(f"Excluded {ignored:,} invalid or out-of-range entries.")
    totals = _totals(rows)
    if "profit" in totals and not any("profit" in row for row in rows):
        warnings.append("Profit is revenue minus reported expenses. Verify all costs are included.")
    for metric, costs in (("profit", "expense"), ("gross_profit", "cogs")):
        if not any(metric in r for r in rows):
            continue
        filled = sum(metric not in r and "revenue" in r and costs in r for r in rows)
        if filled:
            warnings.append(f"{_name(metric)} was derived for {filled:,} rows using revenue minus "
                            f"{_name(costs).lower()}. Other reported values were preserved.")
        if any(metric not in r and (("revenue" in r) != (costs in r)) for r in rows):
            warnings.append(f"{_name(metric)} has partial coverage. Check missing entries before using ratios.")
    if "roi" in totals:
        warnings.append("ROI uses profit divided by total reported investment.")
    stats, anomalies = _statistics(rows)
    grain = grain if grain in GRAINS else "month"
    keys, periods, changes = _timeline(rows, grain)
    missing = sum("date" not in row for row in rows)
    if periods and missing:
        warnings.append(f"Excluded {missing:,} undated rows from time comparisons only.")
    if keys and keys[-1] - keys[0] + 1 > len(keys):
        warnings.append("Gaps in dates are not counted as zero activity.")
    breakdowns = _breakdowns(rows)
    summary = _summary(totals, len(rows), periods)
    insights = list(_performance(totals, periods, changes, breakdowns))
    insights.extend(_drivers(totals, breakdowns))
    insights.extend(_correlations(rows, totals))
    insights.extend(_seasonality(keys, periods, grain))
    if anomalies:
        top = anomalies[0]
        metric = top["metric"]
        count = len({p["index"] for p in anomalies})
        insights.append(_insight(
            f"Unusual entries in {count:,} {'row' if count == 1 else 'rows'}",
            f"Check the {_name(metric).lower()} of {_fmt(top['value'])} on filtered row "
            f"{top['index'] + 1:,}. Confirm the amount against the original document.",
            f"Distance from the median is {top['score']:.1f} robust standard deviations. "
            "Cutoff 3.5, using the larger overall or side-specific scaled median "
            "absolute deviation, with mean deviation for ties.",
            "negative",
        ))
    return {
        "breakdowns": breakdowns, "insights": insights, "anomalies": anomalies,
        "totals": totals, "warnings": warnings, "stats": stats,
        "periods": periods, "changes": changes, "summary": summary,
        "forecast": _forecast(keys, periods, grain), "assumptions": ASSUMPTIONS,
    }


# Ordered aliases favor specific measures such as gross profit over profit.
METRIC_WORDS = {
    "gross_margin": r"gross (?:profit )?margin",
    "margin": r"(?:net |profit )?margin",
    "gross_profit": r"gross profit",
    "expense_ratio": r"expense ratio",
    "roi": r"roi|return on investment",
    "cogs": r"cogs|cost of goods(?: sold)?|cost of sales",
    "opex": r"opex|operating (?:expense|cost)s?",
    "budget_variance": r"budget variance|budget vs\.? actual|over budget",
    "inflow": r"(?:cash )?inflows?|credits?",
    "outflow": r"(?:cash )?outflows?|debits?",
    "cash_flow": r"cash ?flow",
    "profit": r"profit(?:s|ability)?|net income|earnings|bottom line",
    "revenue": r"sales|revenue|income|turnover|top line",
    "expense": r"expenses?|expenditures?|costs?|spend(?:ing)?",
    "budget": r"budgets?",
    "payable": r"payables?",
    "receivable": r"receivables?",
    "investment": r"investments?",
    "amount": r"amounts?",
    "value": r"values?",
}
STAT_WORDS = {
    "median": r"median", "mean": r"mean|average|avg", "stddev": r"standard deviation|stddev",
    "variance": r"variance", "count": r"count|how many", "max": r"maximum|max",
    "min": r"minimum|min",
}


def _find(query, choices):
    for key, pattern in choices.items():
        if re.search(r"\b(?:" + pattern + r")\b", query):
            return key
    return None


def _fact(report, metric, stat):
    if not stat:
        value = report["totals"][metric]
        text = f"{_name(metric)} is {_fmt(value, metric)} for the filtered selection."
        if metric == "budget_variance":
            text += " This is actual expense minus the expense budget."
        return {"answer": text, "metric": metric}
    stats = report["stats"].get(metric)
    if not stats:
        return {"answer": "A total is available, but no individual rows support that statistic."}
    suffix = None if stat in ("count", "variance") else metric
    return {
        "answer": f"{_name(metric)} {_name(stat).lower()} is {_fmt(stats[stat], suffix)} "
                  f"across {stats['count']:,} reported values. Statistics use the full population.",
        "metric": metric, "table": [stats],
    }


DIMENSION_WORDS = {
    "department": r"departments?|teams?|divisions?|dept|business units?",
    "category": r"categor(?:y|ies)|segments?|products?",
    "region": r"regions?|countries|country|markets?|geograph(?:y|ies)",
    "city": r"cities|city|locations?",
    "source": r"sources?|customers?|clients?|channels?|vendors?",
}


def _group_choice(report, metric):
    order = ("source", "category", "region", "department") if metric == "revenue" else (
        "department", "category", "region", "source")
    for dim in order:
        if len(_rank(report["breakdowns"][dim], metric)) > 1:
            return dim
    return None


def _allocation(report, metric, dimension, query, savings):
    dimension = dimension or _group_choice(report, metric)
    if not dimension:
        return {"answer": f"Map a source, category, department or region to break down {_name(metric).lower()}."}
    descending = not re.search(r"lowest|bottom|least|smallest|underperform", query)
    groups = _rank(report["breakdowns"][dimension], metric, descending)
    if not groups:
        return {"answer": f"No {dimension} groups contain {_name(metric).lower()} in this selection."}
    lead = groups[0]
    words = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "ten": 10}
    match = re.search(r"\b(?:top|bottom)\s+(\d{1,3}|one|two|three|four|five|ten)\b", query)
    limit = 10
    if match:
        token = match[1]
        limit = min(25, max(1, int(token) if token.isdecimal() else words[token]))
    rank = "highest" if descending else "lowest"
    text = (f"{lead['label']} has the {rank} {_name(metric).lower()} by {dimension} "
            f"at {_fmt(lead[metric], metric)} across {lead['count']:,} filtered "
            f"{'row' if lead['count'] == 1 else 'rows'}.")
    if savings:
        text += (" Review this group's recurring charges and vendor terms first. "
                 "The records do not establish how much can be saved.")
    if len(groups) > limit:
        text += f" Showing {limit} of {len(groups):,} groups."
    return {
        "answer": text, "metric": metric,
        "table": [{_name(dimension): g["label"], _name(metric): g[metric]} for g in groups[:limit]],
        "chart": [{"label": g["label"], "value": g[metric]} for g in groups[:limit]],
    }


def _unusual(report, metric):
    hits = [h for h in report["anomalies"] if not metric or h["metric"] == metric]
    if not hits:
        return {"answer": "No reported values passed the anomaly threshold. The test needs "
                          "at least eight observations per measure and checks for unusually "
                          "large deviations from the median."}
    count = len({h["index"] for h in hits})
    return {
        "answer": f"Flagged {len(hits):,} unusual {'value' if len(hits) == 1 else 'values'} "
                  f"in {count:,} filtered {'row' if count == 1 else 'rows'}. "
                  "The score measures distance from the median in robust standard deviations. "
                  "Review scores above 3.5 against source documents. Showing up to 10 values.",
        "table": [{"Row": h["index"] + 1, "Metric": _name(h["metric"]),
                   "Amount": h["value"], "Score": round(h["score"], 2)} for h in hits[:10]],
    }


TIME_WORDS = {
    "quarter": r"quarter(?:s|ly)?|qoq",
    "year": r"year(?:s|ly)?|annual(?:ly)?|yoy",
    "month": r"month(?:s|ly)?|mom",
}


def _predict(report, rows, metric, grain, query):
    metric = metric or next(iter(report["forecast"]), next(iter(report["totals"])))
    points = report["forecast"].get(metric, [])
    if not points and grain == "quarter" and "next quarter" in query:
        # A short monthly history may still cover the next full calendar quarter.
        clean, _ = _clean(rows)
        keys, periods, _ = _timeline(clean, "month")
        if keys:
            horizon = 5 - keys[-1] % 3
            months = _forecast(keys, periods, "month", horizon).get(metric, [])[-3:]
            if months:
                expected = math.fsum(point["value"] for point in months)
                return {
                    "answer": f"Expected {_name(metric).lower()} for the next calendar quarter "
                              f"is {_fmt(expected)}. This sums the three monthly forecasts "
                              f"from {months[0]['period']} to {months[-1]['period']}. {ASSUMPTIONS}",
                    "metric": metric, "table": months,
                    "chart": [{"label": p["period"], "value": p["value"]} for p in months],
                }
    if not points:
        return {"answer": f"No forecast available for {_name(metric).lower()}. "
                f"Forecasts need at least six consecutive {grain}s ending at the latest "
                "dated period and support revenue, expense, profit and cash flows."}
    first = points[0]
    return {
        "answer": f"Projected {_name(metric).lower()} in {first['period']} is {_fmt(first['value'])}, "
                  f"with a range of {_fmt(first['low'])} to {_fmt(first['high'])}. {ASSUMPTIONS}",
        "table": points, "metric": metric,
        "chart": [{"label": p["period"], "value": p["value"]} for p in points],
    }


def _driver_change(rows, metric, grain, period_pair, dimension, delta):
    if not dimension or not delta or metric in PERCENT:
        return ""
    clean, _ = _clean(rows)
    values = defaultdict(lambda: defaultdict(list))
    for row in clean:
        if "date" not in row:
            continue
        period = _label(_period_id(row["date"], grain), grain)
        if period in period_pair:
            values[row.get(dimension, "Unassigned")][period].append(row)
    shifts = []
    for label, groups in values.items():
        previous, latest = [_totals(groups[p]).get(metric) for p in period_pair]
        if previous is not None and latest is not None and (latest - previous) * delta > 0:
            shifts.append((abs(latest - previous), label, previous, latest))
    if not shifts:
        return ""
    _, label, before, after = max(shifts)
    return (f" Among matched {dimension} groups, {label} had the largest move in that "
            f"direction, from {_fmt(before)} to {_fmt(after)}. This identifies a "
            "contributor, not a cause.")


def _compare(report, rows, metric, grain, query):
    periods = report["periods"]
    selected = metric or next((k for k in PRIORITY if any(k in p for p in periods)), None)
    if not selected or not any(selected in p for p in periods):
        return {"answer": "Map a date column and a financial measure to compare periods."}
    columns = [metric] if metric else [k for k in PRIORITY if k in report["totals"]][:4]
    table = [{"Period": p["period"], **{_name(k): p.get(k) for k in columns}} for p in periods[-12:]]
    chart = [{"label": p["period"], "value": p[selected]} for p in periods[-12:] if selected in p]
    text = f"Two consecutive {grain}s with {_name(selected).lower()} are needed to measure change."
    if len(periods) >= 2:
        a, b = periods[-2:]
        v1, v2 = a.get(selected), b.get(selected)
        if v1 is not None and v2 is not None:
            text = (f"{_name(selected)} was {_fmt(v1, selected)} in {a['period']} and "
                    f"{_fmt(v2, selected)} in {b['period']}.")
            change = report["changes"].get(selected)
            if change is not None:
                direction = "increase" if change > 0 else "decrease"
                text += (f" That is a {abs(change):.2f}% {direction}." if change
                         else " There was no change.")
                if re.search(r"why|driver|explain|cause", query):
                    dimension = _find(query, DIMENSION_WORDS) or _group_choice(report, selected)
                    reason = _driver_change(rows, selected, grain, [a["period"], b["period"]],
                                            dimension, v2 - v1)
                    text += reason or " The records alone cannot establish a cause."
            elif v1 == 0:
                text += " Percentage change is undefined from a zero base."
            else:
                text += " These periods are not consecutive."
    return {"answer": text, "metric": selected, "table": table, "chart": chart}


MONTHS = ("january", "february", "march", "april", "may", "june",
          "july", "august", "september", "october", "november", "december")


def _restrict_dates(rows, query):
    """Never silently substitute the whole selection for an explicit calendar period."""
    years = set(re.findall(r"\b(?:19|20)\d\d\b", query))
    quarters = set(re.findall(r"\bq([1-4])\b", query))
    calendar = re.sub(r"\bmay (?:i|we|you)\b", "", query)
    months = {f"{i:02d}" for i, label in enumerate(MONTHS, 1)
              if re.search(rf"\b(?:{label}|{label[:3]})\b", calendar)}
    months.update(re.findall(r"\b(?:19|20)\d\d-(\d\d)\b", query))
    days = set(re.findall(r"\b\d{4}-\d\d-(\d\d)\b", query))
    if not years and not quarters and not months:
        return rows, "", ""
    if (max(map(len, (years, quarters, months, days))) > 1 or (quarters and months)
            or re.search(r"before|after|since|until|between|forecast|projected|predict", query)):
        return rows, "", ("Select the relevant dates in the dashboard filters, then ask about "
                          "the filtered data. I can also check one historical period by name.")
    scope = " ".join([*years, *["Q" + q for q in quarters],
                      *[MONTHS[int(m) - 1].title() if 1 <= int(m) <= 12 else m for m in months],
                      *days])
    selected = []
    for row in rows:
        try:
            day = date.fromisoformat(row.get("date"))
        except (AttributeError, TypeError, ValueError):
            continue
        if years and str(day.year) not in years:
            continue
        if quarters and str(1 + (day.month - 1) // 3) not in quarters:
            continue
        if months and f"{day.month:02d}" not in months:
            continue
        if days and f"{day.day:02d}" not in days:
            continue
        selected.append(row)
    return selected, scope, ""


def ask(rows, question, grain="month"):
    """Resolve a financial question to an allowlisted operation over the current rows."""
    query = " ".join(str(question)[:1024].casefold().split())
    selected, scope, issue = _restrict_dates(rows, query)
    if issue:
        return {"answer": issue}
    reply = _resolve(selected, query, grain)
    if scope:
        reply["answer"] = f"Filtered to {scope}. " + reply["answer"]
    return reply


def _resolve(rows, query, grain):
    grain = _find(query, TIME_WORDS) or (grain if grain in GRAINS else "month")
    report = analyze(rows, grain)
    totals = report["totals"]
    if not totals:
        return {"answer": report["summary"]}
    metric = _find(query, METRIC_WORDS)
    if metric and metric not in totals:
        return {"answer": f"{_name(metric)} is unavailable from the mapped values in this selection."}
    if re.search(r"forecast|projected|projection|predict|next (month|year|quarter)|outlook", query):
        return _predict(report, rows, metric, grain, query)
    if re.search(r"unusual|abnormal|anomal|outlier|suspicious", query):
        return _unusual(report, metric)
    savings = bool(re.search(r"\b(?:cut|save|reduce|lower|trim|saving|savings|optimi[sz]e)\b", query))
    dimension = _find(query, DIMENSION_WORDS)
    trend = re.search(r"change|increase|decrease|growth|trend|declin|rise|fell|drop|why", query)
    if trend or (not dimension and (re.search(r"compar|over time", query) or _find(query, TIME_WORDS))):
        return _compare(report, rows, metric, grain, query)
    if dimension or savings or re.search(r"breakdown|break down|distribution|drivers?|top \d+", query):
        if not metric:
            if savings:
                metric = "expense"
            elif "underperform" in query:
                metric = "margin"
            else:
                metric = next(k for k in PRIORITY if k in totals)
        if metric not in totals:
            return {"answer": f"No {_name(metric).lower()} is available for this breakdown."}
        return _allocation(report, metric, dimension, query, savings)
    if re.search(r"correlat|seasonal|relationship", query):
        word = "seasonality" if "season" in query else "correlation"
        match = next((i for i in report["insights"] if word in i["title"]), None)
        if metric and match and not any(_name(metric).lower() in match[field].lower()
                                        for field in ("detail", "evidence")):
            match = None
        return {"answer": f"{match['detail']} {match['evidence']}" if match else
                f"No supported {word} pattern met the evidence threshold in this selection."}
    if metric:
        stat = _find(query, STAT_WORDS) if metric != "budget_variance" else None
        return _fact(report, metric, stat)
    if re.search(r"summari[sz]|summary|overview|report|highlights|performance|insight", query):
        return {
            "answer": " ".join([report["summary"]] + [
                f"{i['title']}. {i['detail']}" for i in report["insights"][:2]
            ]),
            "table": [{"Metric": _name(k), "Total": _fmt(v, k)} for k, v in totals.items()],
        }
    if re.search(r"risk|concern|alert|warning", query):
        risks = [i for i in report["insights"] if i["kind"] == "negative"]
        return {"answer": " ".join(i["detail"] for i in risks)
                or "No risk rule triggered for these records. Check coverage before drawing conclusions."}
    return {"answer": "Ask for a summary, a change over time, an expense breakdown or a forecast. "
                      "Available measures include " + ", ".join(_name(k) for k in list(totals)[:5]) + "."}
