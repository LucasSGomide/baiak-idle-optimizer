# 05 — Combat analytics

**Depends on:** 03, 04 · **Status:** done · **Estimate:** 9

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
- `docs/knowledge-base/` stays the human-readable record; this feature generates it rather than
  replacing it.

## As built
What the breakdown learned that the plan above did not already say. The task folder is gone; this is
the record.

- **`mana_spent` is not measurable and was replaced.** `combat_event.mana` means "restored" on a
  `potion` and "drained by a foe" on a `taken`, and spell costs are not in the wire format at all.
  The columns are `mana_restored` and `mana_drained`.
- **`healing_received` needed a new column.** `combatlog-frame.util.ts` parsed `healOther.target`
  but never persisted it, so nothing recorded *who* was healed. `combat_event.target_character_id`
  resolves the name against the capture roster; a name outside the party stays null and is counted.
- **`element` is nullable and part of the rollup grain.** Elemental measures live on rows with an
  element, non-elemental ones (healing, restored mana) on the single `element IS NULL` row per
  character. Each measure is non-zero in exactly one family, so `SUM(col)` needs no filter and
  nothing double-counts. Both unique constraints are `NULLS NOT DISTINCT` — the Postgres default
  would have let the non-elemental grain duplicate silently.
- **`capture_stat` carries two grains.** Character rows hold combat measures; the
  `character_id IS NULL` party row holds `duration_ms`, `xp` and `gold`, because `fx.xp`/`fx.gold`
  carry no member and dividing them across the roster would invent attribution.
- **`duration_ms` is summed wave spans, not capture wall-clock.** Idle time between waves is not
  hunting time and would deflate every per-hour rate. A wave the recording cut off contributes zero.
- **Both rollups run inside the write transactions that produce their inputs**, not as a separate
  call: `wave_stat` at the end of `saveCombatEvents`, `capture_stat` at the end of `saveFxEvents`
  (the first point `yield_event` exists). Each is one set-based `INSERT … SELECT`; no `WaveStat` or
  `CaptureStat` domain object was added, because none would ever have been constructed.
- **Every ratio with a zero denominator is `null`, never `0`** — end to end, from the use case
  through a `type: Number` `@ApiProperty` (gotcha #7) to an em dash on screen. A character who never
  swung has an unknown crit rate, not a 0% one.
- **Parity with `report.py` was exact on the first run**, both committed captures, every compared
  number, with zero dropped events. The script is deleted; the frozen numbers live in
  `packages/api/src/application/read/report-parity.fixture.json` and CI never runs Python.
  `report.py`'s headline "12,929 vs 12,266" is the **hit count**, not damage.
- **`capture:report` replaces `report.py --measurement`.** the rendered record now has a README and is
  appended to, never rewritten — a name collision is an error whose fix is a `label=`.
- The `all` segment is stored but is **not** the default view on either screen: the report screen
  puts it behind a disclosure, and the diff screen has no `all` diff at all.

## Blockers:
- ~~The crit-rate discrepancy (panel vs measured 3.19%)~~ — **bracketed, not resolved.** The API
  returns the measured value unmodified alongside `critRateIsDisputed: true`, and both screens
  render the caveat on every crit figure. No crit number is published bare. Resolving it needs
  game-side data this feature does not have.
