# 38 — Capture data collection gaps

Two independent investigations, sliced so each one's *finding* ships before anything acts on it.
Gap A is split in two — 01 measures whether the missing damage is a mechanic or a reporting gap, 02
corrects the seeded `attackSpeedPct` weight and inverts the sanity test that deliberately asserts
the Rapid Fire stall. Gap B is a single slice, 03. No userscript recording change is planned: the
roadmap says exhaust the back-end first, and whether anything needs recording is 01 and 03's output.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-attack-tick-combatlog-reconciliation.md) | Gap A: reconcile `attack_tick` against `combatlog` damage | back-end | — | 0/6 | not-started |
| [02](02-attack-speed-weight-correction.md) | Gap A: correct the `attackSpeedPct` weight | back-end | 01 | 0/6 | not-started |
| [03](03-crit-multiplier-source.md) | Gap B: find the source of the crit multiplier spread | back-end | — | 0/6 | not-started |
