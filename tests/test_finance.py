"""Reference fixtures for the standalone, in-browser finance engine."""

import copy
import json
import unittest

from engine.finance import analyze


class FinanceTests(unittest.TestCase):
    def test_additive_totals_and_input_integrity(self):
        rows = [{"expense": 15.25}, {"expense": -0.25, "budget": 0, "units": 7}]
        pristine = copy.deepcopy(rows)
        self.assertEqual(analyze(rows)["totals"], {"expense": 15, "budget": 0})
        self.assertEqual(pristine, rows)

    def test_missing_and_invalid_cells_are_never_zeroed(self):
        self.assertFalse(analyze([])["totals"])
        report = analyze([None, {"revenue": None, "profit": "N/A", "expense": True},
                          {"amount": float("inf"), "value": float("nan")},
                          {"value": 1e308}, {"value": 4}])
        self.assertEqual(report["totals"], {"value": 4})
        self.assertTrue(report["warnings"])
        json.dumps(report, allow_nan=False)
