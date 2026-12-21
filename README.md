# Tactical Vision

**Which rounds should a VALORANT coach bring into video review?** Select a zone, compare the same opening across games, and jump to a counterexample. Tactical Vision shows where a player stood when they activated an ability and how often that happened.

[Walkthrough](WALKTHROUGH.md) · [Method and data format](METHODOLOGY.md) · [PyCharm work](JETBRAINS.md) · [Case study](AI_SHOWCASE.md) · [MIT license](LICENSE)

![Scout view of a simulated defender at A Gate in 27 of 36 rounds](media/01-scout.png)

## Run in a browser

Download the source ZIP, extract it, and open **[docs/index.html](docs/index.html)** from the extracted folder. The built-in simulated matches work without a server, account, API key or package installation. English opens by default. Choose **LV** for Latvian.

## Try this in a minute

1. **Scout** opens on Vesper, defending Foundry. In the first 20 seconds, Tripwire was activated from A Gate in **27 of 36** valid rounds. Each dot is a cast origin.
2. **Compare** fixes the area. The first game shows 10/12. The two comparison games contribute 8/12 and 9/12. Select **Comparison 1**.
3. Click **0–5 s** twice. The map isolates R02, then R07. In **Round log**, R07 has events at 4 and 19 seconds. It contributes one round to the first interval.
4. Choose **Back to map** and **Review exception**. In R11 the activation came from B Hall. Check the gate before committing and keep a player watching the other lane.

That practice call is based on a fictional opponent. A coach can test it in a scrim and keep the contradicting rounds in the review.

## Develop and verify

Use a recent Node.js 24 LTS release (at least 24.2). There are no npm dependencies.

```sh
node --test tests/*.test.mjs
node tools/build.mjs
node qa/verify-release.mjs
node server.mjs
```

With the server running, open [Scout](http://127.0.0.1:8796/?lang=en) or [Compare](http://127.0.0.1:8796/?lang=en&view=compare). Stop it with Ctrl+C. The build writes the single-file edition to `docs/index.html`. The `docs` directory is the static site root.

For an independent check, install Python 3.12 and keep Node on PATH. The Python scripts use the standard library.

```sh
python -B -m unittest discover -s tools/timing/src -p "test_*.py"
python -B tools/timing/src/opening_audit.py
```

The audit checks 288 simulated combinations, including round order and the full denominator. The [tooling record](JETBRAINS.md) documents how PyCharm was used.

## Data boundaries

You can import your own supported [JSON v1](METHODOLOGY.md#local-json-v1) sample in the browser. The separate GRID viewer requires eligible access and local source files. Follow [private match analysis](METHODOLOGY.md#private-match-analysis) only if authorized. No GRID match data, licensed game artwork, credentials or private match reports are included.

This independent entry for the [Cloud9 x JetBrains hackathon](https://cloud9.devpost.com/) focuses on utility use in Category 1. It is not affiliated with Cloud9, JetBrains, Riot Games or GRID.
