"""Audit every simulated opening chart without reading a game archive."""
import json
from pathlib import Path
import subprocess
from collections import defaultdict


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


def main():
    """Run the bundled synthetic probe only. No path or match input is accepted."""
    probe = Path(__file__).resolve().parents[1] / "probe.mjs"
    result = subprocess.run(["node", str(probe)], check=True, capture_output=True, encoding="utf-8", timeout=30)
    count = compare(json.loads(result.stdout))
    print(f"PASS | {count} synthetic game/zone views | all valid rounds and four first-cast bins agree")


if __name__ == "__main__":
    main()
