# Tactical Vision 0.3.1

## Would you check the gate before committing?

A coach sees a dense cluster on the map. One player could have created that cluster in just a few rounds. Tactical Vision lets the coach check how often the action happened, when it first happened and which rounds broke the pattern.

## Try the filmed example

Open [docs/index.html](docs/index.html) in a desktop browser. The release opens in English. No sign-in, server or match archive is needed. The map, teams and rounds in this walkthrough are simulated. The video magnifies controls, highlights evidence and adds a pointer over captures of this working build.

| Time | What to try | What to look for |
| --- | --- | --- |
| 00:08 | Select **Scout** and keep the starting filters. | Vesper, Tripwire, defense on Foundry, first 20 seconds. |
| 00:17 | Switch between **Points** and **Density**. | The gold dots show player positions at activation. The map does not reveal the wire's endpoint. |
| 00:25 | Read **A Gate**. | At least one cast originated in the circle in 27 of 36 valid rounds. A round with no cast still counts in the denominator. |
| 00:34 | Click **Compare** and select each of the three games. | The same circle contains a cast in 10 of 12, 8 of 12 and 9 of 12 rounds. The other two games together contribute 17 of 24. |
| 00:52 | Select **Comparison 1** (S02). Find **First cast from the zone**. | Only 3 of 12 rounds have a first cast in the opening five seconds. |
| 00:59 | Click **0–5 s** twice. | The first click shows R02 at 1 second. The next shows R07 at 4 seconds. |
| 01:06 | Open **Round log**. | R07 also has a cast at 19 seconds. Only the earlier event determines the interval. |
| 01:16 | Return with **Back to map** and choose **Review exception**. | R11 shows a cast at B Hall at 11.7 seconds. |
| 01:24 | Return to **Scout**. | Rehearse a gate check with a second player covering the other lane. The example illustrates a practice decision. It makes no prediction about a real team. |

## Development evidence

Two GRID series were used for separate local checks. The public example is independent of those files. In the local viewer, comparison coverage depends on the same roster identities, ability, side, map and coordinate system being available. Lack of a compatible comparison is inconclusive.

JetBrains PyCharm 2026.3.2 command-line inspections and formatting were used on a Python audit module. That module independently computed round order and membership across four five-second intervals. All 288 simulated cases agreed with the JavaScript chart. A second check compared the chart with the two local series. The tests validate the implementation. A coach still needs more evidence before treating a pattern as stable.
