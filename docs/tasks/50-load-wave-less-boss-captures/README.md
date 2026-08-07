# 50 — Load wave-less boss captures, and re-load one from its stored file

Sliced along the path a boss capture takes: first it gets a kind (01), then its combat gets somewhere
to go (02), then a loaded capture can be re-derived from its file (03), then the four recorded runs
are actually recovered and written up (04). Splitting a mixed-encounter file stays with roadmap 12.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-capture-kind-boss-run.md) | `capture.kind` and boss-run inference at load | back-end | — | 0/7 | not-started |
| [02](02-wave-less-combat-attribution.md) | Wave-less combat attribution via a synthetic phase | back-end | 01 | 0/7 | not-started |
| [03](03-capture-reload-command.md) | `capture:reload <id>`, rebuilding the derived rows | back-end | 02 | 0/6 | not-started |
| [04](04-reload-68-71-and-document.md) | Re-load captures 68–71 and write the boss-run knowledge base | docs | 03 | 0/6 | not-started |
