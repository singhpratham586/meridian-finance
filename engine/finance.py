"""Local financial analysis for CPython and the browser's Python worker.

Rows must already be normalized and restricted to one currency by the caller.
Anything outside the metric allowlist is treated as a label, never as code.
"""

import math
from statistics import median
from datetime import date
from collections import defaultdict

METRICS = (
    "revenue", "expense", "profit", "cogs", "inflow", "outflow", "budget",
    "payable", "receivable", "investment", "opex", "gross_profit", "amount", "value",
)


DIMENSIONS = ("category", "department", "region", "source")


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
            amounts[result] = amounts[left] - amounts[right]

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
    return _derive({k: math.fsum(columns[k]) for k in METRICS if k in columns})


def _outliers(metric, pairs, center):
    """Absolute robust z-score, with a mean deviation fallback for ties."""
    if len(pairs) < 8:
        return []
    deviations = [abs(value - center) for _, value in pairs]
    scale = median(deviations) / .67448975
    if not scale:
        scale = math.fsum(deviations) / len(pairs) / .79788456
    if not scale:
        return []
    return [
        {"index": index, "metric": metric, "value": value, "score": deviation / scale}
        for (index, value), deviation in zip(pairs, deviations)
        if deviation > 3.5 * scale
    ]


def _statistics(rows):
    """Population measures over reported row values, with per-column counts."""
    series = {}
    for index, row in enumerate(rows):
        for name, amount in _derive({k: v for k, v in row.items() if k in METRICS}).items():
            series.setdefault(name, []).append((index, amount))
    stats, anomalies = {}, []
    for key, pairs in series.items():
        data = [amount for index, amount in pairs]
        mean = math.fsum(data) / len(data)
        variance = math.fsum((v - mean)**2 for v in data) / len(data)
        stats[key] = {
            "count": len(data), "min": min(data), "max": max(data),
            "mean": mean, "median": median(data), "variance": variance,
            "stddev": math.sqrt(variance),
        }
        if key in METRICS:
            observed = [(i, v) for i, v in pairs if key in rows[i]]
            if observed:
                anomalies.extend(_outliers(key, observed, median(v for _, v in observed)))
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
            "Cutoff 3.5, using scaled median absolute deviation or mean deviation for ties.",
            "negative",
        ))
    return {
        "breakdowns": breakdowns, "insights": insights, "anomalies": anomalies,
        "totals": totals, "warnings": warnings, "stats": stats,
        "periods": periods, "changes": changes, "summary": summary,
        "forecast": _forecast(keys, periods, grain), "assumptions": ASSUMPTIONS,
    }
