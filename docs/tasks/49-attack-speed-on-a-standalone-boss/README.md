# 49 — Does attack speed pay on a boss? The context-dependent weight

Sliced as an experiment, because that is what it is: the two analysis tools land first (01 fixes the
disqualification rule before any data exists, 02 builds the basic-versus-spell split off
`combat_event.source_kind`), then the runs are recorded and loaded, then measured and written up.
Task 05 is conditional — it is implemented only if 04 measures a weight that actually differs by
encounter, and closed as not needed otherwise.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-boss-run-qualification-rules.md) | Boss-run qualification rules, pre-registered | back-end | — | 0/7 | not-started |
| [02](02-basic-versus-spell-damage-split.md) | Split the paladin's damage into basic attacks and spells | back-end | — | 0/6 | not-started |
| [03](03-record-the-p-rapid-ab-on-one-boss.md) | Record and load the `p_rapid` A/B against one boss | back-end | 01, 02 | 0/5 | not-started |
| [04](04-measure-and-write-up-the-boss-arm.md) | Measure both arms and write up §4b | back-end | 03 | 0/6 | not-started |
| [05](05-encounter-context-axis-on-stat-calibration.md) | An encounter context axis on `stat_calibration` | back-end | 04 | 0/8 | not-started |
