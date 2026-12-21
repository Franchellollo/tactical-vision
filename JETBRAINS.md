# JetBrains development record

## Tooling explanation for the submission

We used the JetBrains PyCharm 2026.3.2 open-source build to inspect and format the Python code that checks the opening timing chart. The chart counts a round once, even when a player uses the ability twice. The Python check reads the simulated event rows and independently reconstructs the first cast inside the chosen area. It compares exact round numbers in every five-second interval with the JavaScript output for 288 game and zone combinations. That catches a wrong time bucket even if the overall percentage looks correct.

## Scope of the work

The 0.3.1 change adds the chart in **Compare** and a separate verification module in [tools/timing](tools/timing). Version 0.3 predates this JetBrains work. We used PyCharm's command-line IDE inspections and formatter on the two Python files. We used Node.js for the chart, CPython for the independent calculations and Edge with Playwright for browser tests. The browser runs without Python or PyCharm. No JetBrains account, AI service or trial was activated. The inspection scope contained no match archives. This record makes no claim of organizer approval.

### Why the check matters

The selected example game has three first casts in the first five seconds, two in the next five, two in the third interval and one in the last. Those eight rounds agree with the game card. The denominator is all twelve eligible rounds. Round 7 includes a second cast and must not count twice. Press **0–5 s** repeatedly in the default synthetic comparison to step through rounds 2, 7 and 10.

The [probe](tools/timing/probe.mjs) uses the bundled simulator and the chart function. Its output stays in memory. The [auditor](tools/timing/src/opening_audit.py) groups the raw simulated rows separately and uses squared distances and a minimum over timestamps. It reports a mismatch if the set of views, eligible rounds or ordered round memberships differs. These comparisons check implementation consistency. They cannot establish how well a simulated sample represents a real opponent.

### Verification record

On 21 December 2026 we used JetBrains PyCharm OSS build PC-263.9005.85 on Windows x64, with Python 3.12.14 and Node.js 24.24.0. The archive was checked against the digest of the [JetBrains release](https://github.com/JetBrains/intellij-community/releases/tag/pycharm%2F2026.3.2) and the launcher signature was valid.

| Check | Observed result |
| --- | --- |
| PyCharm formatter | Two files needed changes. The formatter updated both and the next dry run accepted both. |
| PyCharm inspection | Both project files were analyzed. The final XML directory contained the inspection descriptions and no issue files. |
| Separate positive control | A deliberately faulty file outside the project produced six findings across five inspection types, including unreachable code and an unused local variable. |
| Python tests | Four passed, covering boundaries, repeated casts, an earlier cast outside the zone, empty rounds, invalid rounds, duplicate input and missing views. |
| Cross-check | 288 of 288 synthetic views agreed on every eligible and classified round. |
| Node.js | 49 tests passed at the time of this inspection. The subsequent series timing checks bring the suite to 52. |
| Browser | Checked the web and offline synthetic comparison in English and Latvian at seven widths from 320 to 1366 pixels. Verified the interval counts, filtering and click sequence. |

The IDE log reported missing bundled descriptions for PyPep8NamingInspection and PyShadowingBuiltinsInspection. A separate undefined-function control did not trigger a finding. An empty inspection report is not proof of correctness. Both the runtime tests and the independent comparison are required.

### Repeat the check

Open only `tools/timing` as a PyCharm project and choose a local Python 3.12 interpreter. Node.js 24 must be on PATH. The shared run configuration **Audit simulated opening** runs the Python cross-check. The module definition and [inspection profile](tools/timing/inspection.xml) contain no user directory or access token.

From the repository root, run these checks with no server or private data.

```sh
node --test tests/*.test.mjs
python -B -m unittest discover -s tools/timing/src -p "test_*.py"
python -B tools/timing/src/opening_audit.py
node tools/build.mjs
```

For IDE verification, close the instance using this project first. In PowerShell, set `$pycharm` to your own `pycharm64.exe` and use a fresh output directory outside the source tree. Omit `-dry` only when you want to apply formatting.

```powershell
$project = (Resolve-Path -LiteralPath '.\tools\timing').Path
$out = Join-Path $env:TEMP ('timing-inspection-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $out
& $pycharm format -allowDefaults -dry -r -m '*.py' "$project\src"
& $pycharm inspect $project "$project\inspection.xml" $out -v2 -d "$project\src" -format xml
```

### Source fingerprints

| File | SHA-256 |
| --- | --- |
| tools/timing/src/opening_audit.py | `54c7ba201be4cd3ac978ab71930112c48238b0a802355999234132b303360b4c` |
| tools/timing/src/test_opening_audit.py | `6c41f8ea6850dfa73b49fc1558ba8ae40f18118e5323c0e6e18b038d6b23c9cb` |
| tools/timing/probe.mjs | `42b9c0e7168ce13deebd5c1d60c1811a795237fa542462eca98bbd20f1c50492` |
| tools/timing/inspection.xml | `dcaa0d6844e1b16bd17237a5b77b771a19b80b07e78e0ceed5bfec25478596e3` |

See the [competition deliverables](https://cloud9.devpost.com/details/submission-specifics), [PyCharm inspections](https://www.jetbrains.com/help/pycharm/command-line-code-inspector.html) and [PyCharm formatting](https://www.jetbrains.com/help/pycharm/command-line-formatter.html).
