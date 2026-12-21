# Methods and optional local inputs

## Compare the same position in other games

Choose **Compare** in the English interface. The public demo is deliberately fictional. Its first game covers 10 of 12 rounds. The other two games together cover 17 of 24. Click a game card to inspect the separate evidence. **Scout** returns to the original sample.

1. Choose a player, team, map, ability, side, interval and circle. By default the first compatible comparison is selected. The badges separate the reference from the tests. Check whether the patch changed before interpreting differences.
2. Each card shows rounds in the circle divided by valid rounds. Exceptions are the sum of rounds with casts elsewhere only and rounds without casts in this interval. Excluded observations stay outside the denominator. A blank rate means no eligible comparison. A zero rate still has valid rounds.
3. Gold points show the selected game's cast origins. Violet diamonds show reference origins on the same coordinate system. Turn them off using **Reference casts**. A mint reticle marks the chosen round. The XY scale bar uses source units. It is not a real-world distance. Density and context never affect the counts.
4. Choose **Review exception** to isolate one round. The reference and background disappear. If the ability was unused during the window, the note distinguishes a later activation, an earlier use and a whole round with no recorded use. Open **Round sequence** in the private view for the corresponding game's other recorded events.
5. The comparison denominator uses the other series only. A single additional series, or fewer than ten valid comparison rounds, triggers a small-sample warning. Changing one binary outcome shifts a rate computed over N rounds by 100 / N percentage points. Deltas use the exact fractions before rounding. These are exploratory checks without a claim of statistical significance.

For a synthetic example or import the first matching game in file order selects the default comparison circle. Each distinct game ID in this format represents a separate series by assumption. Keep labels and coordinates stable across games. The app cannot detect two identical imports under different fictitious IDs. Private series are checked against source identities.

## First cast from the zone

Choose **Compare** with the **0–20 s** window. The four five-second bars show when the player first activated the selected ability from inside the circle in each valid round. A cast exactly at 5, 10 or 15 seconds belongs to the interval beginning at that time. A cast at 20 seconds is outside the opening window. Earlier uses outside the circle do not prevent an in-zone event from counting. The denominator includes valid rounds with no cast from the zone.

Choose an interval to isolate one of its rounds on the map. Press it again to cycle through the matching rounds. The other game's reference bars stay separate. The time records activation at the player's position and says nothing about when or where the ability took effect.

[Development and independent verification in PyCharm](JETBRAINS.md).

## What is measured

Each input row represents one eligible player, map, ability and round. Use a unique matchId per series, game and feed session if the same map can occur more than once. Resolve replays and side changes before import. Keep zero-cast observations in the data. A file containing only casts would bias the denominator. Set valid to false for incomplete rounds, missing observations or unusable positions. Exclusions are reported separately. Use separate, stable labels for teams and players across matches.

The numerator is the number of eligible rounds with one or more casts from inside the selected circular region during the selected period. The denominator is all valid rounds in the same team, map, player, ability and side sample. The start of a window is included and its end excluded. Negative times denote preparation. Duplicate identical casts are collapsed. Zones can overlap. Zone percentages should not be added. Peak density is a visual aid. It does not drive the percentage. Scout initially picks the highest-count zone in its sample. Compare automatically selects a zone from the reference alone and keeps manually selected zones when switching views. Check the pattern against separate matches before making any prediction.

## When the first five seconds are quiet

For the opening window [0, 20), keep only valid rounds in the comparison series. For the selected player and ability, take the earliest activation **from the selected area** in each round. Discard rounds with an activation there in [0, 5). All remaining eligible rounds enter the denominator, even if the player uses the ability elsewhere or never uses it. Count one hit per round with an activation in the area in [5, 20). Five seconds belongs to the later interval. Twenty seconds lies outside the opening.

In the simulated A Gate example the 24 rounds include 5 early activations, 12 later activations and 7 other rounds. That gives 17/24 overall and 12/19 after a quiet start. The latter is a conditional frequency. No prediction of the next round follows from it. Each comparison series contributes to the overall rate. A series needs at least three quiet rounds to qualify for the consistency check. The evidence grades are practice heuristics.

* **Limited** if the reference has no valid rounds, fewer than ten eligible quiet openings exist, or fewer than two series qualify.
* **Mixed** if the highest and lowest qualifying rates differ by at least 30 percentage points before rounding, or if later activations occur but fewer than two qualifying series show them.
* **Strong** with three or more qualifying series and at least twenty quiet rounds, once neither previous condition applies. **Moderate** covers the remaining eligible samples.
* Rechecking the zone requires moderate or strong evidence and a later activation in at least half the eligible quiet rounds. These are descriptive labels. They do not measure prediction accuracy or statistical significance.

For example, 5/9 and 7/10 support a practice drill in the simulated demo. A constructed 6/6 and 0/4 split gives a pooled rate of 60% but fails the consistency check. Order in a file need not be chronological.

## Replay, self-scout and coach brief

Replay aligns two openings by elapsed round time. Only activation origins appear. The demo stages opposing events for visual context using its second fictional team. They never enter the selected team's scouting counts. Imported JSON shows only supplied observations. The display has no continuous player tracks or ability endpoints.

Self-scout uses the chosen team, map and side. For each player and ability it selects the most frequent opening zone in the first matching game, using map order for ties. It checks that fixed zone across other games. In private mode use the reference series to select the zone, then group other games by original series. A recurring opening needs ten eligible comparison rounds, a frequency of at least 60% and hits in at least two comparison series with three or more eligible rounds each. A spread of at least 30 percentage points between those series suppresses the recurring label. Self-scout requires valid comparison observations. Match prep can also show a reference-only player with the missing comparison explicitly marked. The practice suggestion is a hypothesis to test in a scrim.

The coach brief uses the current selection and lists up to three examples. Use the browser print dialog to save it. Replay and the brief prioritize a manually chosen round by matching its game, round, player, team, side, map and ability. The app picks a contrasting second example where available. Private GRID supports match preparation, the simulator, replay and self-scout. It suppresses print and export actions. Never export private observations through other tools.

## Simulator

Select an entry zone and two distinct five-second windows in the first 20 seconds. Each bar counts valid rounds with at least one activation from the zone during that window. A round can qualify for both bars. This differs from the first-cast chart where a round contributes to at most one interval. The team table uses the same eligible game IDs and the appropriate denominator for each player and ability. If the selected comparison has no valid rounds, the board explicitly identifies the reference-only sample.

### Recorded casts and planned movement

In the simulator, gold dots and violet diamonds mark cast origins in the **Plan** and **Alternative** windows. Both windows use the displayed sample. Compare uses a different legend for reference and comparison games. The data does not identify the target of an ability. The cast counts depend on the selected circle and times. Changing a route, drawing an arrow or playing the rehearsal never changes them.

The numbered players follow a coach's instructions on a shared 0–20 s clock. The built-in three-player drill appears for Northstar defending Foundry with Vesper and Tripwire selected. Other selections start with an empty route set. To edit a path, choose a player number and place points on the map. Use the [keyboard instructions](WALKTHROUGH.md#keyboard-controls) for precise timing.

- Each of up to five routes holds 1–24 points. A point stores a pair of fractions of the displayed map rectangle, measured from its top left, and an arrival time. That keeps sketches aligned when the viewport changes.
- Times increase strictly. The first point defaults to 0 s. New points advance by two seconds or stop at 20 s, whichever comes first. The editor adjusts a point in 0.5 s steps while preserving the order. At 20 s, move the last point earlier or remove it before adding another.
- A marker stays at its first position until its first time and at its final position after the last time. Between points it follows a straight segment with short acceleration and deceleration ramps. Consecutive points at the same location create a hold. The track rows show moving and holding periods.
- The 20 s endpoint belongs to the practice animation. The historical opening still excludes casts at exactly 20 s. The simulator does not infer a player's route, check walls or legal movement speeds, model ability effects or predict a win.

### Strategy library

Choose **Save new** to create a named copy. A saved plan includes the entry zone, the two selected time windows, notes, arrows, lines and timed routes. Its record also contains the name and save time. It omits match observations, playback position and undo history. Use **Library → Open** to restore the plan at zero. **Update** overwrites the active plan after confirmation. **Delete** requires confirmation too. Unsaved changes can be lost on reload.

| Source | Where saved plans live | How to reopen |
| --- | --- | --- |
| Built-in demo with browser storage available | The current browser's local storage | Return to the same page in the same browser profile. Choose the same map, team, side, player and ability, then open **Library**. |
| Demo with storage unavailable | Memory in this tab | Stay in the tab. Reloading or replacing the dataset clears these plans. |
| Imported JSON or private GRID | Memory in this tab only | Stay in the tab with the same dataset. Reloading or replacing it clears the library. |

Look for **This browser** or the tab-only label before relying on a save. If a write fails, check the message and available browser storage. Clearing site data removes saved demo plans. Opening a standalone file and using the local server can give you separate libraries. The application does not sync plans between devices. The simulator's **Plan PDF** prints a static view in demo and imported modes only.

Each plan permits a name of up to 64 characters, up to 6,000 characters of notes, and up to 240 arrows and lines combined. String lengths use JavaScript UTF-16 code units. A saved record is limited to 120,000 such units after JSON serialization. Storage capacity also depends on the browser. The library skips damaged entries and leaves them untouched. If another tab changes a selected plan, check the current entry or save your edits as a new plan.

## Local JSON v1

Use **Data → Download example JSON** for a valid example. Import stays in memory in the current tab. The report download is user initiated. Imported maps use XY coordinates on a uniform scale, with positive Y upwards. No fictional floor plan is applied to an imported dataset. Bounds are ordered as minimum X, minimum Y, maximum X and maximum Y. Radii, X and Y must use the same units. The event location is the player's position at cast time. The landing point is unknown.

```json
{
  "version": 1,
  "maps": [{"name": "Field", "bounds": [0,0,100,100], "zones": [{"name":"Gate","x":20,"y":25,"r":12}]}],
  "rounds": [
    {"matchId":"M01","map":"Field","round":1,"team":"Example","player":"Ivy","side":"defense","ability":"Wire","valid":true,"casts":[{"t":7.8,"x":21,"y":29}]},
    {"matchId":"M01","map":"Field","round":2,"team":"Example","player":"Ivy","side":"defense","ability":"Wire","valid":true,"casts":[]}
  ]
}
```

Supported sides are `defense` and `attack`. Limit files to 8 MiB, 25,000 observations, 75,000 distinct casts and 12 zones per map. A row can include up to 100 casts. This is an intermediate format, not a parser for raw match archives.

## Private match analysis

Use the licensed input option only as an eligible registered participant during the permitted hackathon period, subject to the [data license](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter/blob/main/LICENSE.md). Keep the input folder outside this project. Use Node.js 24 LTS (24.2 or newer) and substitute verified local folders in the examples below. Supply a separate verified directory per series. The first is the discovery source. A server already running must be restarted to pick up changed inputs.

```sh
node tools/check-pilot.mjs "/absolute/private/pilot"
node server.mjs --grid "/absolute/private/pilot" "/absolute/private/holdout"
node tools/check-series.mjs "/absolute/private/pilot" "/absolute/private/holdout"
node qa/verify-release.mjs "/absolute/private/pilot" "/absolute/private/holdout"
```

After starting the private server, open http://127.0.0.1:8867/?lang=en&view=compare on the same machine. If the files change, restart that instance to load the new series. The plain server on 8866 and the standalone build only start with synthetic data. Keep the private server on a trusted machine. Do not tunnel it, share the live screen publicly or host the report. Loopback and origin checks limit browser access. They do not authenticate other programs or local users.

Each input directory contains the event stream as `events.jsonl.zst`, its cast supplement as `abilities.jsonl.zst` and a locally prepared `provenance.json` with a `files` array of objects containing `local` (filename), `bytes` and lowercase `sha256`. Use the same nonempty pinned source revision in every manifest’s top-level `revision` field. Keep the source license alongside the files. The digest check catches changes relative to the local manifest. Obtain both original files directly from the official source. Stop using licensed data when permission ends. Do not commit raw or derived records, observations, screenshots, team data, private provenance or reports.

### Independent comparisons

The private server accepts a reference and up to seven other folders. It detects reused source series and game keys, rejects changed source revisions and incompatible maps, and keeps a count of skipped inputs. The discovery series alone supplies the ranked list, filters and original circles. For each comparison, raw map name and all four bounds must agree. Player and team identities and the unformatted ability key determine matches. A display-name collision cannot stand in for the selected participant. The side and ability come from the round-opening roster. Unused and uncharged slots stay in the sample. Missing slots do not count as negative results.

Where available, the title version is checked per map and only a change indicator is returned. Patches can change strategy or map details even with identical bounds. One additional series cannot establish a lasting tendency. The independently computed check in `tools/check-series.mjs` uses timestamps, roster identities and the original circle for every ranked opening. It independently checks which rounds qualify and their exact order in each of the four first-cast intervals, including eligible comparisons from other series. A missing comparison indicates an absence of compatible observations. It prints aggregate counts only. The standalone release is built from an explicit list of local app files. The release checker inspects it for private content markers and network policy. Never publish a private folder or a screenshot of the real viewer.

### What the private view shows

1. **First 20 seconds** lists early-round tendencies across the series. Choose a tile or open the full list. Selecting a play replaces the filters. An exploratory result needs verification on a separate match.
2. Select a map, team, player, ability, side, period and zone. The projection preserves XY aspect ratio with Y up. A cast origin is an interpolated player position at activation. The display makes no claim about the target point, trajectory, facing direction or map geometry. Faint blue context covers all included casts on the current map. Hide it with the background control. Zoom follows the selected circle.
3. **Review exception** isolates a round with a different result. **Round sequence** shows all validated ability activations for that particular game and round in timestamp order across both teams, including preparation. It starts at the selected cast when available. Step through manually, scrub, or play one event per second. This is an event sequence, not a reconstruction of movement. Source timestamps are still shown. The omitted-observation count is specific to the whole selected round.
4. **Data** reports reference coverage, exclusions and counts of additional and skipped series. Exports and file imports are disabled in this mode. The server validates both inputs before listening and keeps the reduced report in memory only. CLI and private UI tests report totals. QA screenshots use an independent synthetic fixture.

### Pilot method

- Accept a contiguous complete series with ordered five-versus-five round snapshots. Require a consistent active starting roster. Side and abilities come from each round's opening roster, including uncharged abilities. This measures use per round played, not opportunity conditioned on charges or equipment.
- Use feed order to establish game and round membership. Live zero is the timestamp at the end of freeze time. Negative times denote preparation. Pause time is not subtracted. Join on event ID and cross-check series, game, player, ability and timestamp. Reject conflicting identities and broken boundaries.
- Require an in-bounds interpolated position with quality `ok`. A linked but unusable cast disqualifies its entire player-ability-round. Unlinked supplemental signals never add a cast. If one identifies a player-ability-round within the time span, that observation is excluded. Thus a reliable position in a partially unreliable observation may also be dropped. Exact duplicate coordinates at the same time collapse within an observation.
- For each map, consider early casts in the first 20 seconds. If none exist, use all included casts. Sample one candidate per spatial cell of width one tenth of the zone radius. Rank observed origins by distinct player-rounds within 7% of the shorter map span. Retain up to six disjoint circles. Z1 to Z6 are data-derived areas, not official callouts. Outside these circles, points still appear on the map. Selecting a high-density region and measuring its frequency on the same series introduces selection bias.
- Rank each player, ability, map, team and side by its best zone in the opening window with at least two matching rounds. Keep the strongest ability per player, side and zone on a map for each team. Prioritize multi-game support, then share and count. Timing is the median first activation in the zone during matching rounds. For an opening sample of at least six valid rounds and at least three hits covering at least half the sample, a practice suggestion uses a rounded interval spanning the middle half of first activations. It does not predict a future play.
- The independent checker reassigns casts by round time bounds and verifies denominators, in-zone counts, percentages and per-round opening cast counts for the ranked results. Run `node --test tests/*.test.mjs` for the synthetic suite. Run the remaining verification commands in the [README](README.md).
