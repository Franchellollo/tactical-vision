"""Boundary checks for the coach's opening bands."""
import unittest
from opening_audit import after_quiet_start, check_import_order, compare, compare_studies, first_cast_bands


def make_row(number, *casts, valid=True):
    return {"round": number, "valid": valid, "casts": [{"x": x, "y": 0, "t": t} for t, x in casts]}


def series_rows(*pairs):
    """Build a valid reference and one held-out game per (late, quiet) pair."""
    rows = [dict(make_row(1, (1, 0)), matchId="Ref")]
    for index, (late, quiet) in enumerate(pairs, start=1):
        for number in range(1, quiet + 1):
            row = make_row(number, (8, 0)) if number <= late else make_row(number)
            rows.append(dict(row, matchId=f"G{index}"))
    return rows


class OpeningChecks(unittest.TestCase):
    zone = {"x": 0, "y": 0, "r": 2}

    def test_boundaries_and_first_inside(self):
        rows = [
            make_row(2, (0, 7), (9, 2), (5, 0), (5, 0)),
            make_row(1, (-1, 1), (0, -2)),
            make_row(3, (10, 0), (16, 0)),
            make_row(4, (15, 0)),
            make_row(5, (20, 0), (21, 0)),
            make_row(6, (1, 0), valid=False),
            make_row(7),
            make_row(8, (19.999, 0))]
        result = first_cast_bands(rows, self.zone)
        self.assertEqual(result["rounds"], [1, 2, 3, 4, 5, 7, 8])
        self.assertEqual(result["bands"], [[1], [2], [3], [4, 8]])

    def test_no_cast_and_elsewhere_are_in_denominator(self):
        result = first_cast_bands([make_row(1), make_row(2, (2, 3))], self.zone)
        self.assertEqual(result, {"rounds": [1, 2], "bands": [[], [], [], []]})

    def test_duplicate_round_fails(self):
        with self.assertRaises(ValueError):
            first_cast_bands([make_row(1), make_row(1)], self.zone)

    def test_no_views_is_not_a_pass(self):
        with self.assertRaises(AssertionError):
            compare({"demo": {"maps": [], "rounds": []}, "views": []})

    def test_quiet_means_no_early_use_inside_circle(self):
        rows = [dict(make_row(1, (5, 0)), matchId="Z")]
        rows.extend(dict(r, matchId="A") for r in [
            make_row(4, (1, 0), (12, 0)),  # Early in-zone use disqualifies this round.
            make_row(3, (20, 0)),  # Still quiet and never late in [5,20).
            make_row(2, (0, 3), (5, 2), (5, 2), (18, 0)),
            make_row(1, (-1, 0), (19.999, 0)),
            make_row(5, (8, 2), valid=False)
        ])
        rows.append(dict(make_row(1), matchId="B"))
        self.assertEqual(after_quiet_start(rows, self.zone), {
            "reference": "Z", "total": 5, "excluded": 1,
            "quiet": 4, "late": 2, "rate": 50, "examples": [["A", 1], ["A", 2]],
            "bySeries": [
                {"series": 1, "ids": ["A"], "total": 4, "early": 1, "quiet": 3, "late": 2, "rate": 67},
                {"series": 2, "ids": ["B"], "total": 1, "early": 0, "quiet": 1, "late": 0, "rate": 0}
            ],
            "series": 2, "seen": 1, "qualified": 1, "concentrated": True, "spread": None,
            "drift": False, "strength": "limited", "supported": False, "recommend": False
        })

    def test_no_quiet_rounds_has_no_percentage(self):
        rows = [dict(make_row(1, (0, 1)), matchId=game) for game in ["A", "B"]]
        result = after_quiet_start(rows, self.zone)
        self.assertIsNone(result["rate"])
        self.assertIsNone(result["bySeries"][0]["rate"])
        self.assertEqual(result["series"], 0)
        rows.append(dict(make_row(2), matchId="B"))
        self.assertEqual(after_quiet_start(rows, self.zone)["rate"], 0)

    def test_half_percent_rounding_and_short_series(self):
        self.assertEqual(after_quiet_start(series_rows((1, 8)), self.zone)["rate"], 13)
        result = after_quiet_start(series_rows((5, 8), (1, 2)), self.zone)
        self.assertEqual((result["quiet"], result["qualified"], result["strength"]), (10, 1, "limited"))
        self.assertFalse(result["supported"])

    def test_same_six_of_ten_needs_independent_support(self):
        concentrated = after_quiet_start(series_rows((6, 6), (0, 4)), self.zone)
        distributed = after_quiet_start(series_rows((3, 6), (3, 4)), self.zone)
        for result in (concentrated, distributed):
            self.assertEqual((result["late"], result["quiet"], result["rate"]), (6, 10, 60))
        self.assertEqual((concentrated["seen"], concentrated["spread"], concentrated["strength"]), (1, 100, "mixed"))
        self.assertTrue(concentrated["concentrated"])
        self.assertFalse(concentrated["supported"])
        self.assertFalse(concentrated["recommend"])
        self.assertEqual((distributed["seen"], distributed["spread"], distributed["strength"]), (2, 25, "moderate"))
        self.assertTrue(distributed["supported"])
        self.assertTrue(distributed["recommend"])

    def test_one_series_only_even_with_small_gap(self):
        result = after_quiet_start(series_rows((1, 5), (0, 5)), self.zone)
        self.assertTrue(result["concentrated"])
        self.assertFalse(result["drift"])
        self.assertEqual(result["strength"], "mixed")

    def test_one_extra_round_cannot_confirm_recurrence(self):
        result = after_quiet_start(series_rows((1, 5), (0, 5), (1, 1)), self.zone)
        self.assertEqual((result["seen"], result["qualified"], result["spread"]), (2, 2, 20))
        self.assertFalse(result["concentrated"])
        self.assertEqual(result["strength"], "mixed")
        self.assertFalse(result["supported"])

    def test_spread_uses_exact_fractions(self):
        exact = after_quiet_start(series_rows((7, 10), (4, 10)), self.zone)
        rounded = after_quiet_start(series_rows((9, 20), (2, 13)), self.zone)
        self.assertEqual((exact["spread"], exact["drift"], exact["supported"]), (30, True, False))
        self.assertEqual((rounded["spread"], rounded["drift"], rounded["supported"]), (30, False, True))
        self.assertFalse(rounded["recommend"])

    def test_strong_sample_still_requires_a_valid_reference(self):
        rows = series_rows((4, 8), (4, 8), (2, 4))
        result = after_quiet_start(rows, self.zone)
        self.assertEqual((result["quiet"], result["strength"], result["recommend"]), (20, "strong", True))
        rows[0]["valid"] = False
        self.assertFalse(after_quiet_start(rows, self.zone)["supported"])

    def test_swapping_examples_does_not_pass_with_same_counts(self):
        scope = {"map": "M", "team": "T", "player": "P", "ability": "A", "side": "defense"}
        rows = [dict(make_row(i, (6, 1)), matchId=game, **scope) for game, i in [("Z", 1), ("B", 2), ("C", 2)]]
        demo = {"rounds": rows, "maps": [{"name": "M", "zones": [dict(self.zone, name="Gate")]}]}
        result = after_quiet_start(rows, self.zone)
        payload = {"demo": demo, "studies": [{"key": [*scope.values(), "Gate"], "result": result}]}
        self.assertEqual(compare_studies(payload), 1)
        result["examples"].reverse()
        with self.assertRaisesRegex(AssertionError, "Conditional evidence"):
            compare_studies(payload)

    def test_wrong_reference_is_rejected(self):
        rows = [dict(make_row(1, (1, 0)), matchId="S02")]
        rows.extend(dict(r, matchId="S01") for r in [
            make_row(1, (5, 0)), make_row(2), make_row(3, (4, 0)), make_row(4), make_row(5, valid=False)
        ])
        expected = dict(after_quiet_start(rows, self.zone), zone="East")
        check_import_order([expected, expected])
        with self.assertRaisesRegex(AssertionError, "Interleaving"):
            check_import_order([dict(expected, reference="S01"), expected])


if __name__ == "__main__":
    unittest.main()
