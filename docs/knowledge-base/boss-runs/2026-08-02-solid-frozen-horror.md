# Solid Frozen Horror — 2026-08-02

Capture 69, `Solid Frozen Horror - 1`. A standalone boss run: no hunt, no waves while it was
fought. The party is the usual paladin, druid and knight ([../party.md](../party.md)); the capture's
start snapshot is Finório at level 279 — one member's level, not the party's, because
`start_snapshot_id` holds whichever member snapshotted last.

## The segment
- **15:08:51 → 15:11:08 UTC, 137 s.** The first frame of the recording to the boss-kill
  `notify` frame — the loader's synthetic phase. **The kill instant is stated by the file**, not
  inferred from the last combat entry; `autobossstate` is absent at userscript 1.3.0, so there is
  nothing more precise to read.
- 573 combat events and 241 attack ticks, which is every one on disk — nothing was dropped.
- The shortest of the four at 2m17s, and the only one where the knight took almost nothing. 52 combat frames follow the kill — the Cobras wave the player was returned to, which is what had loaded before roadmap 50 and is *not* in the numbers below.

## Damage inside the fight

| Character | Damage dealt | Hits | Crits | Crit rate | Damage taken | Healing done |
|---|---:|---:|---:|---:|---:|---:|
| Finório (paladin) | 170,536 | 141 | 14 | 9.93% | 0 | 0 |
| Finéco (druid) | 77,349 | 126 | 5 | 3.97% | 0 | 571 |
| Finésio (knight) | 44,356 | 137 | 1 | 0.73% | 2,790 | 0 |
| **Party** | **292,241** | | | | | |

- Party damage rate over the phase: **2,133 /s**.
- Yield: 267,756 xp, 94 gold.
