"""Local financial analysis for CPython and the browser's Python worker.

Rows must already be normalized and restricted to one currency by the caller.
Anything outside the metric allowlist is treated as a label, never as code.
"""

import math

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


def _totals(rows):
    columns = {}
    for row in rows:
        for key, value in row.items():
            if key in METRICS:
                columns.setdefault(key, []).append(value)
    return {k: math.fsum(columns[k]) for k in METRICS if k in columns}


def analyze(rows, grain="month"):
    """Return a JSON-safe report without mutating the source records."""
    rows, ignored = _clean(rows)
    warnings = []
    if ignored:
        warnings.append(f"Excluded {ignored:,} invalid or out-of-range entries.")
    totals = _totals(rows)
    return {"totals": totals, "warnings": warnings}
