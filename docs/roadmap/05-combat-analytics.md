# 05 — Combat analytics

## Context
- The first feature that produces value rather than plumbing. It replaces `report.py` with queries:
  damage share per character and element, crit rate, heal share, sustain, kills, xp and gold per
  hour — all computed per wave so boss and trash never get averaged together. It also settles the
  open question of whether a heal-focused druid build pays for itself, using the 824 measured heals
  instead of an opinion.

## Technical Details:
- **Back-end** — `application/read` use cases over DAO interfaces; no aggregates loaded (read path
  bypasses the domain).
- **Back-end** — rollups materialized at ingest, not per query: captures and waves are immutable
  once loaded, so their derived numbers can never go stale.
- **Database** — `wave_stat(wave_id, character_id, element, damage, hits, crits, kills, healing_done,
  healing_received, damage_taken, mana_spent)`.
- **Database** — `capture_stat(capture_id, character_id, …)` rolled up from `wave_stat`, plus
  boss/trash splits and per-hour rates.
- **Database** — indexes on `combat_event(wave_id, character_id)` and `wave(capture_id, is_boss)`;
  these two carry every analytic query.
- **Front-end** — capture report screen: element split, damage share, crit rate, heal contribution,
  sustain, xp/gold per hour, boss vs trash side by side.
- **Front-end** — capture-vs-capture diff, replacing `report.py --diff`.
- **Dependencies** — none beyond doc 04.
- **Seeders** — none.
- **Back-end** — parity test: the ported report must reproduce `report.py` output on the two
  committed captures before `report.py` is retired.

### Technical References:
- Measured baseline to reproduce: paladin 12,929 `dealt` vs druid 12,266 in the 123-minute capture.
- Damage share currently disagrees with itself across the repo (34.54% / 34.2% / 34.5%) — this
  feature makes the query the answer and retires the restated figures.
- Healing is `combatlog` only: `healOther` 824, `healSelf` 36. `fx.heal` is **not** extra healing —
  its 13,642 frames are passive regen at 1–2 hp (targetId 0) plus a duplicate of the 2,526 druid
  potion entries.
- Sustain: 3,386 potion entries in 123 min; the baseline burned 896 mana potions in 42 minutes.
- Effective HP is measurable as damage-to-kill: Glooth Brigand ~5,450 vs base 2,400 × `monster 200%`
  = 4,800, i.e. ~13% overkill. Use that factor when inferring anything from damage totals.
- Crit rate: the bonuses panel disagrees with the measured 3.19%; every crit-weighted number carries
  this as a known unknown until resolved.
- Boss waves are 15.7% of all combat events — never fold them into an average silently.
- `measurements/` stays the human-readable record; this feature generates it rather than replacing
  the folder.

## Blockers:
- Doc 04 (capture ingestion) must be loading waves and combat events.
- Doc 03, for attributing a capture to the character state that produced it.
- The crit-rate discrepancy (panel vs measured 3.19%) should be resolved or explicitly bracketed
  before crit numbers are published in the UI.

## Estimate Value:
- 9
