# How we used PyCharm to check the coach’s evidence

## The decision behind the number

A coach sees **63%** and opens a suggested round. What happens if the percentage is right but the round is wrong? In the simulated Foundry example, S02 R12 shows Vesper using Tripwire from A Gate at 15.8 seconds. S02 R11 has a cast from B Hall instead. We want the coach to see why those rounds support different decisions.

For version 0.4.0, we used **JetBrains PyCharm 2026.3.2 OSS** to format and inspect the Python code that checks the chart and its round links. Open [tools/timing](tools/timing) as a PyCharm project, select a Python 3.12 interpreter with Node 24 on PATH and run **Audit simulated opening**. The project includes the [run configuration](tools/timing/.run/Audit_simulated_opening.run.xml) and our [inspection profile](tools/timing/inspection.xml). The browser demo runs independently of the IDE.

## Release check for 0.6.0

A fresh PyCharm 2026.3.2 command-line inspection ran on an isolated copy of the two Python source files with the checked-in Tactical Vision profile. The inspection log named both files. The process exited with code 0 and wrote no finding reports. The source hashes matched before and after the check. The audit files still match the 0.5.0 fingerprints below.

We also ran 96 Node tests and 14 Python tests with Node 24.24.0 and Python 3.12.14. All passed. We then changed a copy of the results in memory. Replacing S02 R12 with R11 kept the displayed percentage at 63%. The independent Python audit rejected the wrong round and a separate change to the reference game. [Reproduce the round check](AI_SHOWCASE.md#reproduce-the-late-round-check).

## Two independent paths through the same simulation

1. The [Node probe](tools/timing/probe.mjs) generates the public fixtures and runs the same JavaScript filters, comparisons, first-cast chart and late-use calculation as the application.
2. The [Python audit](tools/timing/src/opening_audit.py) starts from the original simulated rows. It groups them by player and game, tests the squared distance to each zone centre, and places the earliest qualifying cast in a five-second interval. It compares exact round numbers and order for all 288 game and zone views.
3. Python excludes the first matching game from the comparison sample. It counts valid rounds with no cast from the zone during [0, 5) seconds and checks how many had one during [5, 20). It verifies the denominator, exclusions, percentage, supporting series and ordered game and round IDs across 96 comparisons.
4. In 0.5.0 the audit also counts early and late activations for each series. It compares exact fractions to check the gap between series, the evidence rating and whether the app recommends a second check. Each distinct game in these public fixtures represents one series.

For A Gate, the two comparison games contribute 24 rounds. Five had an early activation, leaving 19. Of those, 12 had a later activation in the zone. **12 / 19 rounds = 63%** after rounding. The split is 5/9 in S02 and 7/10 in S03. The rates differ by about 14 percentage points, giving moderate support. The reference game stays out of both counts. If there are no qualifying rounds the percentage is undefined. These simulated results illustrate the method and cannot establish a real opponent’s behaviour.

## Command-line checks for 0.5.0

Using Python 3.12.16 and Node.js 24.24.0, we ran 14 Python unit tests. All passed. Python and JavaScript agreed on 288 chart views, 96 comparisons, two import orders and seven additional scenarios. We used synthetic rows throughout. We did not rerun PyCharm formatting or inspection for these changes.

Three scenarios have the same pooled rate of **60%**. The different recommendations show why the split matters.

| Late activations per quiet start | Rating | Recommend a second check? |
| --- | --- | --- |
| 6/6 and 0/4 | Mixed | No. Only one series contributes any late activations. |
| 3/6 and 3/4 | Moderate | Yes. Both series contribute late activations and their rates differ by 25 percentage points. |
| 5/8 and 1/2 | Limited | No. The second series has fewer than three quiet starts. |

Two further scenarios check the 30 percentage point cutoff. The gap between 7/10 and 4/10 reaches it exactly. The gap between 9/20 and 2/13 rounds to 30 points but falls below the cutoff. The last two scenarios check a strong result across three series and a case where one extra round cannot establish repetition.

We also introduced two errors in memory. Python rejected an incorrect support flag for 6/6 and 0/4, then rejected a one-round shift between the two A Gate denominators even though the pooled rate stayed at 63%.

## What we verified for 0.4.0

On 21 December 2026 we ran the signed PyCharm Windows launcher, build PC-263.9005.85, with isolated IDE state. We used Python 3.12.14 and Node.js 24.24.0 to run the code. OpenAI Codex helped implement and run the checks. The audit uses synthetic data. We did not use JetBrains Air or Junie.

| Check | Observed result |
| --- | --- |
| PyCharm formatter | The dry run flagged both changed Python files. We applied the formatter and the second dry run accepted both. |
| PyCharm inspection | The IDE inspected both Python files in an isolated project copy. SHA-256 checks confirmed that the inspected files and profile matched version 0.4.0. The XML output contained inspection descriptions and no finding files. |
| Static analysis control | We added an unused local variable to a separate copy of the audit. PyCharm reported the unused value on line 84. |
| [Python unit tests](tools/timing/src/test_opening_audit.py) | Nine passed, including repeated casts, 5- and 20-second boundaries, excluded rows, empty denominators and rounding. |
| Cross-check | All 288 chart views and all 96 comparison views agreed. Two arrangements of an unrelated player’s row both chose S02 as the reference and S01 for comparison. |
| Deliberate data errors | Replacing S02 R12 with R11 in memory left 63% unchanged. Python rejected the example list. It also rejected an incorrect reference ID in one import order. |

The IDE log warned that bundled descriptions were missing for PyPep8NamingInspection and PyShadowingBuiltinsInspection. In 0.3.1 an independent undefined-function test did not trigger a finding. IDE checks have limits. We retain the executable tests and verify example IDs even when the percentages match.

## Reproduce the checks

From the repository root, no server or private inputs are needed.

```sh
python -B -m unittest discover -s tools/timing/src -p "test_*.py"
python -B tools/timing/src/opening_audit.py
```

To repeat the IDE checks, close any instance using this project first. Set `$pycharm` to your own `pycharm64.exe` path and use a fresh folder outside the source tree. Omit `-dry` only to apply formatting.

```powershell
$project = (Resolve-Path -LiteralPath '.\tools\timing').Path
$out = Join-Path $env:TEMP ('timing-inspection-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $out
& $pycharm format -allowDefaults -dry -r -m '*.py' "$project\src" | Out-Host
& $pycharm inspect $project "$project\inspection.xml" $out -v2 -d "$project\src" -format xml | Out-Host
```

### SHA-256 fingerprints for the 0.5.0 command-line audit

| File | SHA-256 |
| --- | --- |
| tools/timing/src/opening_audit.py | `02395d23def094441d845e251e2e6b6d1c7f25d3ad13bfa16ed2f32df251a507` |
| tools/timing/src/test_opening_audit.py | `df34869dbb532256726e72eed8e1be607e065796dfbdbb7d16ae93ab7ace1ab9` |
| tools/timing/probe.mjs | `bcf8bc64c9ddbe27e5d3850d8c7b568c74be7a1aa3ca8f005d03eab223cb3e10` |

### Archived SHA-256 fingerprints for 0.4.0

| File | SHA-256 |
| --- | --- |
| tools/timing/src/opening_audit.py | `cffa679bdca8d381b612f75b8e103d5b65862c78e0c557415586bf4e2ae8b1db` |
| tools/timing/src/test_opening_audit.py | `abe3eabf72661acc89a7ad1c2cdf39582c2a22912a3ec808e9ed4b46226248c2` |
| tools/timing/probe.mjs | `d97e2d451ab6e5e5e4cfde9c0babcbae63b6dd9b09e407287986017fc48c32cd` |
| tools/timing/inspection.xml | `dcaa0d6844e1b16bd17237a5b77b771a19b80b07e78e0ceed5bfec25478596e3` |

See the [competition deliverables](https://cloud9.devpost.com/details/submission-specifics), [PyCharm inspections](https://www.jetbrains.com/help/pycharm/command-line-code-inspector.html) and [PyCharm formatting](https://www.jetbrains.com/help/pycharm/command-line-formatter.html).
