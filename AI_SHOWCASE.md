# Right percentage, wrong round

## A coach's second click

Tactical Vision helps a VALORANT coach decide which rounds to review. In our simulated game S02, a defender used Tripwire from A Gate in eight of twelve defensive rounds. The opening chart groups each round by the time of its first cast from that area.

A coach clicks the first bar twice. The second click should open round 7, where the defender cast at four seconds and again at nineteen. What if it opened round 8 instead? Its first qualifying cast came at 7.9 seconds. That would send the coach looking for an early setup in a round where the player set up later.

**Could our tests catch that mistake if every number on the chart stayed the same?**

## What Codex and PyCharm contributed

We used OpenAI Codex to help implement the chart, create test cases and write a separate Python check. We gave the check a different route to the answer. Node.js exports the raw simulated events and the chart's round lists. Python groups the events, calculates the squared distance to the chosen point and selects the earliest qualifying cast in each valid round. It checks every round ID in order, including the list of rounds that form the denominator.

We used JetBrains PyCharm 2026.3.2 to format and inspect the Python checker and its tests from the command line. The formatter changed both files. A second dry run passed. We also tested the inspection setup itself. A separate faulty file triggered six findings, including unreachable code. A second control with an undefined function produced no warning. That result gave us a practical reason to keep the runtime tests alongside the IDE inspections.

## A test the percentage cannot pass on its own

We swapped rounds 7 and 8 between the first two intervals in a copy of the JavaScript output held in memory. The app and its source data stayed untouched.

| First cast from A Gate | Original round IDs | Deliberately swapped IDs |
| --- | --- | --- |
| 0 to under 5 s | 2, **7**, 10 | 2, **8**, 10 |
| 5 to under 10 s | 3, **8** | 3, **7** |
| 10 to under 15 s | 5, 9 | 5, 9 |
| 15 to under 20 s | 12 | 12 |

The overall rate stayed at **8/12**. The four bar heights stayed at **3, 2, 2, 1**. The Python check rejected the swapped IDs and passed all **288** original views again.

A coach uses the chart to choose a round. That turned out to be the most useful thing to test. These results establish agreement on the simulated data. They cannot predict how a real opponent will play.

## A second test with the same percentage in 0.4.0

For the later-activation test we replaced S02 R12 with S02 R11 in memory. The total stayed at 12/19, but the latter activation was at B Hall. The independent Python check rejected the substitution. It also checked both input orders for a player who first appears in a different game. See [the PyCharm record](JETBRAINS.md) and [the executable tests](tools/timing/src/test_opening_audit.py).

Codex assisted with the implementation, tests, demonstration editing and documentation. The [0.6.0 demonstration](https://youtu.be/mGXRi_V_QwU) uses simulated matches, English Kokoro narration and original music. Whisper checked the spoken words against the script. The analytical results are computed by the application and checked with separate Python code.

## Reproduce the experiment

Use Python 3.12 and Node.js 24 from the repository root. Run the snippet in a Python session. It reads only the built-in simulation. The PyCharm configuration, inspection commands and limitations are documented in `JETBRAINS.md`.

```python
import json
import subprocess
import sys
from copy import deepcopy

sys.path.insert(0, "tools/timing/src")
from opening_audit import compare

raw = subprocess.check_output(["node", "tools/timing/probe.mjs"])
baseline = json.loads(raw)
assert compare(baseline) == 288
trial = deepcopy(baseline)
key = ["Foundry", "Northstar", "Vesper", "Tripwire", "defense", "S02", "A Gate"]
view = next(v for v in trial["views"] if v["key"] == key)
bands = view["result"]["bands"]
assert bands == [[2, 7, 10], [3, 8], [5, 9], [12]]
bands[0][1], bands[1][1] = bands[1][1], bands[0][1]
assert [len(b) for b in bands] == [3, 2, 2, 1]
assert len(view["result"]["rounds"]) == 12
print("S02 | 8/12 | 3, 2, 2, 1 | second 0-5 s click now points to R08")
try:
    compare(trial)
except AssertionError as issue:
    if "Round membership mismatch" not in str(issue):
        raise
    print("PASS | auditor caught the swapped rounds")
else:
    raise RuntimeError("The incorrect round assignment went undetected")
print("Unchanged views checked again:", compare(baseline))
```


## Reproduce the late round check

The 0.6.0 release check repeated this experiment. Run the snippet from the repository root with Python 3.12 and Node 24. It changes only an in-memory copy of the synthetic report.

```python
import json
import subprocess
import sys
from copy import deepcopy

sys.path.insert(0, "tools/timing/src")
from opening_audit import compare_studies

baseline = json.loads(subprocess.check_output(["node", "tools/timing/probe.mjs"]))
assert compare_studies(baseline) == 96
trial = deepcopy(baseline)
key = ["Foundry", "Northstar", "Vesper", "Tripwire", "defense", "A Gate"]
result = next(s["result"] for s in trial["studies"] if s["key"] == key)
slot = result["examples"].index(["S02", 12])
result["examples"][slot] = ["S02", 11]
assert (result["late"], result["quiet"], result["rate"]) == (12, 19, 63)
try:
    compare_studies(trial)
except AssertionError as issue:
    if "Conditional evidence mismatch" not in str(issue):
        raise
    print("PASS | caught the wrong round at 63%")
else:
    raise RuntimeError("The incorrect example went undetected")
```
