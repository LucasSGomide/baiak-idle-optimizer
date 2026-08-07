# 52 — Attribute combat events to the ability that produced them

**Depends on:** 51 · **Status:** not-started · **Estimate:** 7

## Context
- **`combatlog` never says what produced a hit**, so every per-action number the project has
  measured is a ratio of means over an unknown mixture of basic attacks and spells. That is why
  roadmap 38 measured `attackSpeedPct` at 0% and why its crit multiplier drifted 1.03×–2.39×.
- **The ability id is on the wire and now recorded.** The `Prison` diagnostic (2026-08-06, written
  up in `explorations/08`) paired four spells to four `fx.projectile.missileId` values at a median
  offset of **−3 ms, spread 22–31 ms**, and found a fifth id sitting on the paladin's attack ticks
  **79/81 within 200 ms** — the basic attack, isolated for the first time.
- **`fx.hit.targetId` is a per-mob id.** Five display names resolved to **70 distinct mobs** over
  1,323 matched hits, zero ids spanning two names. Every "targets per action" figure computed so far
  is a `count(distinct foe_name)` and therefore an undercount.
- **The recorder already keeps both** (userscript 2.6.0) and declares what it kept (2.7.0). The
  loader still skips them, so the frames land in `.captures/` and reach no table. This item is the
  missing half.
- **Attribution is partial by construction and must stay so.** Projectiles exist only for things
  that fly: the paladin is solved, the druid is solved by its rod's death proc (42 hits / 42 swings),
  and the knight is not — 255 physical / 255 ice against 70 swings and 72 `exori` casts, with the
  swing period and the cooldowns beating together.
- Unblocks 49 and 43, and closes `explorations/08`.

## Technical Details:
- **Database** — `combat_event` gains a nullable `source_kind`
  (`basic | spell | weapon_element`) and a nullable `ability_id`. Nullable because a hit that cannot
  be attributed must stay unattributed rather than be guessed into a bucket, exactly as
  `character_id` already is.
- **Database** — `combat_event` gains a nullable `foe_instance_id` from `fx.hit.targetId`, so two
  mobs sharing a display name stop collapsing into one row.
- **Database** — a `missile_id → ability` mapping table, seeded from measurement rather than from the
  bundle. `missileId` 37 is the paladin basic attack; 38/29/28/35 are `exori dir san`,
  `adori mas frigo`, `exori dir moe`, `exevo tempo mas san`.
- **Back-end** — the loader stops dropping `fx.projectile` and `fx.hit`, and gains readings for both
  in `capture-frame.mapper.ts` alongside the five that exist.
- **Back-end** — the attribution rule is **equal counts plus ordered matching**, not
  nearest-preceding-cast. The naive rule was tried and returned `exura sio` for 37–64% of every
  missile id, because the healer's casts blanket the timeline.
- **Back-end** — the amount comes from joining `projectile(toX,toY)` to `hit(x,y)` within 400 ms;
  measured recovery was 191 of 207.
- **Back-end** — `userscriptVersion` gates the whole path. A capture whose `recorder_fx_drop`
  contains `projectile` cannot be attributed and must load exactly as it does today.
- **Back-end** — no attribution is written until the rule is validated against a capture where the
  answer is known by construction, per the same discipline roadmap 21 imposed on hunt resolution.

### Technical References:
- [explorations/08](../explorations/08-combat-action-model.md) — the whole diagnostic, its numbers,
  and the failed first attempt worth not repeating.
- [explorations/07](../explorations/07-damage-formula.md) — the four damage sources; the weapon
  element proc is the one this item must not misfile as a basic attack.
- `packages/api/src/application/write/capture-frame.mapper.ts` — the five existing fx readings and
  the `recorderFxDrop` / `userscriptVersion` accessors.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `combat_event`, and
  `recorder_fx_drop` added by the 2.7.0 work.
- `tools/socket-capture/baiak-socket-capture.user.js:92` — the measured verdict on each fx subtype.
- `.captures/70cc338d….ndjson` — the first capture recorded under 2.7.0, and the fixture this should
  be built against.
- [49](49-attack-speed-on-a-standalone-boss.md), [43](43-damage-formula-collection-and-fit.md) — the
  two measurements this makes interpretable.
- [51](51-capture-repository-return-shapes.md) — the repository shape this writes through.

## Blockers:
- **Melee basic attacks have no id and this item cannot give them one.** The knight stays
  unattributed. Any acceptance criterion phrased as "every hit is attributed" is unmeetable — it
  must be phrased per source kind.
- **The missile→ability map is measured, not authoritative.** Five ids from one ~3-minute capture.
  Ids for spells nobody cast that session are unknown, and a wrong row silently mislabels damage,
  which is worse than a null. The map needs a confidence rule and a way to add rows from later
  captures.
- **The 16 unmatched projectiles of 207 are unexplained**, as are missile ids 15 (n=9) and 9 (n=7),
  which matched neither cast nor swing — most likely monster ranged attacks, unconfirmed.
- **Volume is untested at capture scale.** `hit` was 2,459 frames in a 6,214-line capture; a
  full-length hunt is ~40× that, and `combat_event` already batches at 2,000 rows per statement
  (`capture.drizzle.repository.ts:83`).
- **The 72 pre-2.6.0 captures can never be attributed.** The frames were dropped before storage, so
  every historical measurement stays a mixture and cannot be re-derived.
