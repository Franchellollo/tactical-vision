# Tactical Vision 0.6.0

[**Launch the demo**](https://franchellollo.github.io/tactical-vision/?view=compare) · [**Watch the 1:48 walkthrough**](https://youtu.be/mGXRi_V_QwU) · [**Try the simulator**](https://franchellollo.github.io/tactical-vision/?view=board)

**Five quiet seconds. Would you send your team through A Gate?** In two simulated VALORANT games, Vesper went five seconds without using Tripwire from the gate in 19 rounds. In **12 of those 19** rounds, Vesper used it there before the 20-second mark.

Tactical Vision helps a coach find the rounds behind that number and rehearse a response. Try sending two players to check the gate while a third covers B Hall.

![A Foundry rehearsal with numbered player routes and two time windows for ability casts](media/08-rehearsal.png)

**Read the map in two layers.** Fixed dots and diamonds on the simulator show where an ability was activated in the selected intervals. The numbered players follow routes you can edit. Moving them changes the practice plan. It leaves every observation and count intact.

[Walkthrough and keyboard controls](WALKTHROUGH.md) · [Methods and data format](METHODOLOGY.md) · [PyCharm work](JETBRAINS.md) · [Case study](AI_SHOWCASE.md) · [MIT license](LICENSE)

## Try a play in one minute

1. Open the [live demo](https://franchellollo.github.io/tactical-vision/) or extract the [source ZIP](https://github.com/Franchellollo/tactical-vision/archive/refs/heads/main.zip) and open **`docs/index.html`** in your browser. The fictional demo runs offline without an account, API key, server or package installation. English is the default. Choose **LV** for Latvian.
2. Select **Simulator**. The default Foundry example compares 0–5 s and 10–15 s at A Gate. Press **Play plan** to follow the three example routes on a shared 20-second clock.
3. Pick **4**. Click a starting point and a few more points through Mid. Drag a point to move it. Use **−** or **+** to adjust the selected point by half a second. Choose **Return to start**, then play again.
4. Add a team note, enter **Gate Check** in **Plan name** and choose **Save new**. If the status says **This browser**, reload the same page, return to **Simulator** and choose **Library → Gate Check → Open**. Check that the fourth route and your note are back.

The library follows the selected map, team, side, player and ability. Save changes explicitly. **This tab only** means a reload or data reset will erase that library. This always applies to imported JSON and private GRID data. [Storage details and limits](METHODOLOGY.md#strategy-library)

## Check the evidence

1. **Scout** opens on Vesper, defending Foundry. In the first 20 seconds, Tripwire was activated from A Gate in **27 of 36** valid rounds. Each dot is a cast origin.
2. **Compare** fixes the area. The first game shows 10/12. The two comparison games contribute 8/12 and 9/12. Select **Comparison 1**.
3. Click **0–5 s** twice. The map isolates R02, then R07. In **Round log**, R07 has events at 4 and 19 seconds. It contributes one round to the first interval.
4. Choose **Back to map** and **Review exception**. In R11 the activation came from B Hall. Check the gate before committing and keep a player watching the other lane.
5. In **Compare**, open **Late rounds** to check the individual examples. Use **Watch side by side** to inspect two different openings at the same clock time. The replay shows recorded activation points.
6. In **Self-scout**, pick a team habit and use **Inspect games** to check the underlying observations. Select **Coach brief** to print or save a PDF in English or Latvian.

A selected round follows you into Replay and the coach brief. Look at the split across series before turning a pattern into a drill. For example, the [consistency check](METHODOLOGY.md#when-the-first-five-seconds-are-quiet) flags 6/6 in one series and 0/4 in another as mixed evidence, even though the combined rate is 60%.

![Scout view of a simulated defender at A Gate in 27 of 36 rounds](media/01-scout.png)

## Develop and verify

Use a recent Node.js 24 LTS release (at least 24.2). There are no npm dependencies.

```sh
node --test tests/*.test.mjs
node tools/build.mjs
node qa/verify-release.mjs
node server.mjs
```

With the server running, open [Scout](http://127.0.0.1:8866/?lang=en), [Compare](http://127.0.0.1:8866/?lang=en&view=compare) or [Simulator](http://127.0.0.1:8866/?lang=en&view=board). Stop it with Ctrl+C. The build writes the single-file edition to `docs/index.html`. The `docs` directory is the static site root.

For an independent check, install Python 3.12 and keep Node on PATH. The Python scripts use the standard library.

```sh
python -B -m unittest discover -s tools/timing/src -p "test_*.py"
python -B tools/timing/src/opening_audit.py
```

The audit checks 288 simulated combinations, 96 comparisons of late activations, two import orders and seven series controls, including round order and the full denominator. The [tooling record](JETBRAINS.md) documents how PyCharm was used.

## Data boundaries

You can import your own supported [JSON v1](METHODOLOGY.md#local-json-v1) sample in the browser. The separate GRID viewer on port 8867 requires eligible access and local source files. Follow [private match analysis](METHODOLOGY.md#private-match-analysis) only if authorized. No GRID match data, licensed game artwork, credentials or private match reports are included.

This independent entry for the [Cloud9 x JetBrains hackathon](https://cloud9.devpost.com/) focuses on utility use in Category 1. It is not affiliated with Cloud9, JetBrains, Riot Games or GRID.
