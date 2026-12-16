"""Local financial analysis for CPython and the browser's Python worker.

Rows must already be normalized and restricted to one currency by the caller.
Anything outside the metric allowlist is treated as a label, never as code.
"""

import math
from statistics import median

METRICS = (
    "revenue", "expense", "profit", "cogs", "inflow", "outflow", "budget",
    "payable", "receivable", "investment", "opex", "gross_profit", "amount", "value",
)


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


def _statistics(rows):
    """Population measures over reported row values, with per-column counts."""
    series = {}
    for index, row in enumerate(rows):
        for name, amount in _derive({k: v for k, v in row.items() if k in METRICS}).items():
            series.setdefault(name, []).append((index, amount))
    stats = {}
    for key, pairs in series.items():
        data = [amount for index, amount in pairs]
        mean = math.fsum(data) / len(data)
        variance = math.fsum((v - mean)**2 for v in data) / len(data)
        stats[key] = {
            "count": len(data), "min": min(data), "max": max(data),
            "mean": mean, "median": median(data), "variance": variance,
            "stddev": math.sqrt(variance),
        }
    return stats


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
    stats = _statistics(rows)
    return {"totals": totals, "warnings": warnings, "stats": stats}
