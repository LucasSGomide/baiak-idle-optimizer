# 32 — Controlled respec A/B runs

Tasks for [roadmap 32](../../roadmap/32-controlled-respec-ab-runs.md).

**Read this before starting any of them.** The in-game runs this item consumes cannot be recorded
usefully until [roadmap 34](../../roadmap/34-capture-recording-hygiene.md) ships — a capture
currently links whatever character snapshot is newest, so a respec between two runs is recorded
nowhere. The first attempt (captures 5 and 6, Draken, 2026-07-31) produced a structurally perfect
pair with no label. Tasks 01, 02 and 04 are all implementable now against existing data; task 03 is
the one that needs real pairs.

Runs still to do, once 34 lands: `atkPct` vs `dmg_holy`, `critChance` vs `atkPct`,
`attackSpeedPct` vs `atkPct`, `special_tactics` 3 vs 0, and Double Shot I on vs off.
`special_gift_of_life` needs no run — task 04 derives it from captures already recorded.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-homogeneous-segment-damage-rate.md) | Homogeneous-segment damage rate | back-end | — | 0/8 | not-started |
| [02](02-run-pair-comparison.md) | Run-pair comparison | back-end | 01 | 0/9 | not-started |
| [03](03-stat-weight-calibration.md) | Stat weight calibration | back-end | 02 | 0/9 | not-started |
| [04](04-death-frequency.md) | Death frequency | back-end | 01 | 0/7 | not-started |
