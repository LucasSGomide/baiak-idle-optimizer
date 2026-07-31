# 34 — Capture recording hygiene: snapshots, naming, deletion

Tasks for [roadmap 34](../../roadmap/34-capture-recording-hygiene.md).

This item unblocks [roadmap 32](../../roadmap/32-controlled-respec-ab-runs.md), whose A/B runs are
unrecordable until a capture carries a snapshot at both ends and a label that says which arm of the
experiment it is.

The roadmap doc's three undecided blockers were settled before the breakdown, and each task carries
the decision that shapes it:

- **Hard delete, not a soft-delete flag** — a flag would have to be filtered on in every doc 05
  aggregate forever, and forgetting once corrupts a number silently.
- **The stop snapshot fires on every recording**, not on request — only-on-request depends on the
  operator remembering, which is the failure this item exists to fix.
- **A levelup mid-recording does not stop the recorder** — one unspent talent point plus small
  HP/mana does not move a damage rate. Roadmap 04's "flag, do not split" stance stands.

Tasks 01, 02 and 03 are independent and can go in any order. 04 needs 02's and 03's routes in
`openapi.json` before it compiles.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-snapshot-at-recording-boundaries.md) | Snapshot at recording boundaries | back-end | — | 8/8 | done |
| [02](02-capture-name.md) | Capture name: column, record-time, rename | back-end | — | 8/8 | done |
| [03](03-delete-a-capture.md) | Delete a capture | back-end | — | 6/6 | done |
| [04](04-captures-screen-name-and-delete.md) | Captures screen: name and delete | front-end | 02, 03 | 7/7 | done |
