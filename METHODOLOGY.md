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

After starting the private server, open http://127.0.0.1:8797/?lang=en&view=compare on the same machine. If the files change, restart that instance to load the new series. The plain server on 8796 and the standalone build only start with synthetic data. Keep the private server on a trusted machine. Do not tunnel it, share the live screen publicly or host the report. Loopback and origin checks limit browser access. They do not authenticate other programs or local users.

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
