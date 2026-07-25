# Measurements

Observed numbers from live play. **This is the source of truth for anything measured** — if a build
file, wiki page or the roadmap quotes a crit rate, a damage split or a proc rate, it should link here
rather than restate the figure.

Produced by [`tools/socket-capture/`](../tools/socket-capture/): the userscript tees the game's
Colyseus frames to a local sink, and `report.py` turns a capture into a report.

## Files

| File | What |
|---|---|
| `2026-07-25-glooth-baseline.{md,json}` | 42 min on the Glooth Bandit hunt. **Pre-respec baseline** for the Royal Paladin Divine Hybrid |

The `.json` is the machine-readable form — feed two of them to `report.py --diff` to compare.

## Adding one

```bash
make socket-capture label=<what-changed>     # 15 min, then writes both files here
make socket-capture duration=30m label=<what-changed>
```

Then compare two of them:

```bash
make capture-compare before=<file> after=<file>   # .json or raw .ndjson
```

Files are named `<date>-<hunt>[-<label>]` — never `before`/`after`. A capture is only meaningful next
to the hunt and the character state it was taken under, and "before" stops meaning anything after the
second respec. The date and hunt come out of the capture (the game sends the hunt id on join), so
only the label is yours to choose; make it say what was different about the run. A second capture of
the same hunt on the same day without a label is refused rather than overwritten.

## Rules

- **The window is fixed at 15 minutes and starts at the first combat frame.** Longer is better for
  rare procs — pass `duration=`. The first version of the baseline above was generated 5½ minutes in
  and reported a **5.6%** crit rate; the finished 42-minute capture says **2.48%**. Short samples on
  rare procs are badly noisy — that difference propagated into four documents before it was caught.
- **With `duration=0` the sink runs until ctrl-c and keeps appending** for as long as the game is
  open. Re-run the report if the capture file grew after the report was written.
- **A measurement describes one hunt and one gear/tree state.** Record both. Damage taken by element
  is a property of the *hunt*, not of the character.
- **Rare procs need long captures.** `fatal` (Onslaught) did not fire once in 11,598 hits, which is a
  fact about the gear (no Onslaught attribute rolled), not a proc rate.
