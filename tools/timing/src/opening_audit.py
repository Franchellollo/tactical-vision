"""Audit every simulated opening chart without reading a game archive."""
import json
from pathlib import Path
import subprocess
from collections import defaultdict
from fractions import Fraction


def first_cast_bands(rounds, circle):
    """Classify eligible rounds by their earliest in-circle cast during live play."""
    by_band = [[], [], [], []]
    eligible = []
    for row in sorted(rounds, key=lambda r: r["round"]):
        if not row["valid"]:
            continue
        number = row["round"]
        if number in eligible:
            raise ValueError("Repeated round in the same game and filter scope")
        eligible.append(number)
        times = []
        for point in row["casts"]:
            second = point["t"]
            if not (0 <= second < 20):
                continue
            distance_sq = (point["x"] - circle["x"]) ** 2 + (point["y"] - circle["y"]) ** 2
            if distance_sq <= circle["r"] ** 2:
                times.append(second)
        if times:
            first = min(times)
            by_band[int(first // 5)].append(number)
    return {"rounds": eligible, "bands": by_band}


def expected_views(data):
    """Use raw demo rows, before any application filters or cast deduplication."""
    groups = defaultdict(list)
    for row in data["rounds"]:
        keys = ("map", "team", "player", "ability", "side", "matchId")
        groups[tuple(row[field] for field in keys)].append(row)
    maps = {m["name"]: m for m in data["maps"]}
    for key, rows in groups.items():
        for zone in maps[key[0]]["zones"]:
            yield [*key, zone["name"]], first_cast_bands(rows, zone)


def compare(payload):
    """Fail on missing views, different denominators or different round identities."""
    actual = {}
    for view in payload["views"]:
        key = tuple(view["key"])
        if key in actual:
            raise AssertionError("A game and zone were shown twice")
        actual[key] = view["result"]
    checked = 0
    for keys, expected in expected_views(payload["demo"]):
        if expected != actual.pop(tuple(keys), None):
            raise AssertionError("Round membership mismatch in synthetic view " + str(checked + 1))
        checked += 1
    if actual or not checked:
        raise AssertionError("Unexpected or empty chart set")
    return checked


def percent(fraction):
    """Round an exact nonnegative ratio to a whole percent, breaking ties up."""
    return int(100 * fraction + Fraction(1, 2))


def support(by_series, reference_valid, quiet, late):
    """Judge replication from raw counts. Rounded percentages never decide a boundary."""
    seen = sum(game["late"] > 0 for game in by_series)
    series = sum(game["quiet"] > 0 for game in by_series)
    ratios = [Fraction(game["late"], game["quiet"]) for game in by_series if game["quiet"] >= 3]
    qualified = len(ratios)
    concentrated = seen == 1 and series >= 2
    gap = max(ratios) - min(ratios) if qualified >= 2 else None
    drift = gap is not None and gap >= Fraction(3, 10)
    if not reference_valid or quiet < 10 or qualified < 2:
        strength = "limited"
    elif drift or concentrated or (late and sum(r > 0 for r in ratios) < 2):
        strength = "mixed"
    elif qualified >= 3 and quiet >= 20:
        strength = "strong"
    else:
        strength = "moderate"
    supported = strength in ("moderate", "strong")
    return {"series": series, "seen": seen, "qualified": qualified, "concentrated": concentrated,
            "spread": percent(gap) if gap is not None else None, "drift": drift, "strength": strength,
            "supported": supported, "recommend": supported and 2 * late >= quiet}


def after_quiet_start(rows, zone):
    """Public fixtures assign one series to each game, in first matching row order."""
    games = defaultdict(list)
    for row in rows:
        games[row["matchId"]].append(row)
    reference = next(iter(games))
    reference_valid = any(r["valid"] for r in games.pop(reference))
    total = excluded = quiet = 0
    examples = []
    by_series = []
    for index, (match_id, game_rows) in enumerate(games.items(), start=1):
        opening = first_cast_bands(game_rows, zone)
        valid = len(opening["rounds"])
        early, *later = opening["bands"]
        eligible = valid - len(early)
        hits = sorted(n for band in later for n in band)
        by_series.append({"series": index, "ids": [match_id], "total": valid, "early": len(early),
                          "quiet": eligible, "late": len(hits),
                          "rate": percent(Fraction(len(hits), eligible)) if eligible else None})
        total += valid
        excluded += len(game_rows) - valid
        quiet += eligible
        examples.extend([match_id, n] for n in hits)
    late = len(examples)
    rate = percent(Fraction(late, quiet)) if quiet else None
    return {"reference": reference, "total": total, "excluded": excluded,
            "quiet": quiet, "late": late, "rate": rate, "examples": examples,
            "bySeries": by_series, **support(by_series, reference_valid, quiet, late)}


def compare_studies(payload):
    """Check all held-out views, including order and identity of example rounds."""
    groups = defaultdict(list)
    fields = ("map", "team", "player", "ability", "side")
    for row in payload["demo"]["rounds"]:
        groups[tuple(row[field] for field in fields)].append(row)
    maps = {m["name"]: m for m in payload["demo"]["maps"]}
    actual = {tuple(view["key"]): view["result"] for view in payload["studies"]}
    if not actual or len(actual) != len(payload["studies"]):
        raise AssertionError("Missing or repeated comparison")
    checked = 0
    for scope, rows in groups.items():
        for zone in maps[scope[0]]["zones"]:
            key = (*scope, zone["name"])
            expected = after_quiet_start(rows, zone)
            if actual.pop(key, None) != expected:
                raise AssertionError(f"Conditional evidence mismatch for {key}")
            checked += 1
    if actual:
        raise AssertionError("Unexpected comparison")
    return checked


def check_import_order(probes):
    """Both arrangements must use S02 to pick the zone and hold out only S01."""
    expected = {"zone": "East", "reference": "S02", "total": 4, "excluded": 1,
                "quiet": 3, "late": 1, "rate": 33, "examples": [["S01", 1]],
                "bySeries": [{"series": 1, "ids": ["S01"], "total": 4, "early": 1, "quiet": 3, "late": 1, "rate": 33}],
                "series": 1, "seen": 1, "qualified": 1, "concentrated": False, "spread": None,
                "drift": False, "strength": "limited", "supported": False, "recommend": False}
    if probes != [expected, expected]:
        raise AssertionError("Interleaving changed reference, zone or held-out evidence")


def check_controls(controls):
    """Check fixed scenarios separately from the simulator, including the 30-point boundary."""
    outcomes = {
        "concentrated": ("mixed", False),
        "distributed": ("moderate", True),
        "thin": ("limited", False),
        "boundary": ("mixed", False),
        "rounded": ("moderate", False),
        "strong": ("strong", True),
        "sparse": ("mixed", False)
    }
    if controls.keys() != outcomes.keys():
        raise AssertionError("Unexpected or missing series controls")
    for name, (strength, recommend) in outcomes.items():
        control = controls[name]
        expected = after_quiet_start(control["rounds"], {"x": 8, "y": 5, "r": 2})
        if control["result"] != expected or (expected["strength"], expected["recommend"]) != (strength, recommend):
            raise AssertionError(f"Series control failed for {name}")
    return len(outcomes)


def main():
    """Run the bundled synthetic probe only. No path or match input is accepted."""
    probe = Path(__file__).resolve().parents[1] / "probe.mjs"
    result = subprocess.run(["node", str(probe)], check=True, capture_output=True, encoding="utf-8", timeout=30)
    payload = json.loads(result.stdout)
    count = compare(payload)
    studies = compare_studies(payload)
    check_import_order(payload["probes"])
    controls = check_controls(payload["controls"])
    print(f"PASS | {count} opening charts | {studies} held-out zone checks | "
          f"two interleaved import orders | {controls} series controls")


if __name__ == "__main__":
    main()
