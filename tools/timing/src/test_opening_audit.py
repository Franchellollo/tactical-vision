"""Boundary checks for the coach's opening bands."""
import unittest
from opening_audit import compare, first_cast_bands


def make_row(number, *casts, valid=True):
    return {"round": number, "valid": valid, "casts": [{"x": x, "y": 0, "t": t} for t, x in casts]}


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


if __name__ == "__main__":
    unittest.main()
