# Ratmiral Blackwhiskers — 2026-08-02

Capture 71, `Ratmiral Blackwhiskers - 1`. A standalone boss run: no hunt, no waves while it was
fought. The party is the usual paladin, druid and knight ([../party.md](../party.md)); the capture's
start snapshot is Finório at level 280 — one member's level, not the party's, because
`start_snapshot_id` holds whichever member snapshotted last.

## The segment
- **15:48:56 → 15:56:36 UTC, 460 s.** The first frame of the recording to the boss-kill
  `notify` frame — the loader's synthetic phase. **The kill instant is stated by the file**, not
  inferred from the last combat entry; `autobossstate` is absent at userscript 1.3.0, so there is
  nothing more precise to read.
- 3,761 combat events and 869 attack ticks, which is every one on disk — nothing was dropped.
- **This file holds two encounters.** After the kill it runs on into six announced Cobras waves — 494 further combat frames — and the capture's own `xp`, `gold` and `duration_ms` cover both, so its per-hour rates are diluted and are not quoted here. The per-character damage below is the boss phase alone. Splitting a mixed file into two captures is roadmap 12's decision, not roadmap 50's.

## Damage inside the fight

| Character | Damage dealt | Hits | Crits | Crit rate | Damage taken | Healing done |
|---|---:|---:|---:|---:|---:|---:|
| Finório (paladin) | 569,294 | 469 | 57 | 12.15% | 78,124 | 40,045 |
| Finéco (druid) | 249,041 | 451 | 9 | 2.00% | 0 | 309,279 |
| Finésio (knight) | 116,505 | 456 | 0 | 0.00% | 360,779 | 0 |
| **Party** | **934,840** | | | | | |

- Party damage rate over the phase: **2,032 /s**.
- xp and gold are **not** quoted: the capture's totals cover the Cobras waves too.
