# 03 — `fx`-derived events: casts, attack ticks, yields, levelups

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** back-end · **Depends on:** 01

## Context
- The four small tables fed by `fx` frames. They resolve actors differently from `combatlog` —
  by `memberId`/`slot`, not vocation — and feed rotation analysis (doc 07) and yield-per-hour
  rather than combat totals, so they ship independently of task 02.

## Technical details
- **Database** — `cast_event(wave_id, character_id, words, cd_ms, gcd_ms, group, at)` from `fx.cd`;
  `attack_tick(wave_id, character_id, interval_ms, at)` from `fx.atk`; `yield_event` from
  `fx.xp` / `fx.gold`; `levelup_event` from `fx.levelup`.
- **Database** — the spell `group` enum gets an explicit `enumName` shared across all usages
  (non-negotiable 3 / gotcha #2). All four cascade on wave delete.
- **Back-end** — actor resolution: `fx` identifies the actor by `memberId`/`slot`, and **the capture
  file never declares its roster**. The party order can change between runs, so the mapping is
  re-derived from every file rather than configured. `slot`, `memberId` and `targetId` are one shared
  index space (proven by signal 2 below). Three independent signals, verified against both captures
  in `tools/socket-capture/captures/`, all agreeing on `member 0 = Finório = paladin`,
  `member 1 = Finéco = druid`:
  1. **Cast vote (primary).** `fx.cd {slot}` fires within milliseconds of the `combatlog` entry for
     the same action, and `combatlog` names the actor's `voc`. Counting vocations over a ±50 ms
     window and discarding ambiguous windows (two members acting in the same instant) gives
     `slot 0 → paladin` 1894 votes / 0 contrary and `slot 1 → druid` 2056 / 0. Then `voc` → character
     by the unique-vocation rule. Works on any capture containing combat.
  2. **Heal target (corroboration, yields a name).** `fx.heal {targetId, amount}` matches the
     co-timed `healOther {target, amount}`, which carries a literal character name —
     `targetId 0 → "Finório"`, 824 votes against 1 stray. Needs a healer in the party.
  3. **Levelup (corroboration, exact but rare).** `fx.levelup {memberId}` is co-timed to the
     millisecond with `log "{name} subiu para level {level}"`. Only 8 events in a 123-minute capture.
- **Database** — `capture_member(capture_id, member_id, character_id, resolved_by, vote_count)`
  persists the derived roster. `resolved_by` and `vote_count` are what distinguish "resolved by 2000
  clean votes" from "resolved by one stray levelup" when a downstream number looks wrong. On
  disagreement between signals, warn with structured context and keep the highest-vote mapping.
- **Back-end** — a member no signal resolves stays out of `capture_member`; its `fx` rows load with a
  null `character_id` rather than being dropped or guessed.
- **Back-end** — `fx.cd` = `{slot, words, cd, group, gcd}`, e.g. `exori dir san` cd 4000 gcd 2000
  group `attack`.
- **Back-end** — `fx.atk` = `{memberId, cd}` — measured auto-attack interval, e.g. 1606.43 ms.
  Stored as a float-capable interval, not truncated to an integer.
- **Back-end** — v1.2.0 captures carry extra `fx` subtypes the denylist later dropped; the loader
  writes the four it knows and skips the rest without failing.
- **Back-end** — each event is attributed to the wave live at its timestamp; an event before the
  first `log` frame is dropped with a counted log line, same rule as task 02.
- **Back-end** — domain objects map to and from rows without importing Drizzle schemas
  (non-negotiable 1 / gotcha #3).

## Acceptance criteria
- [x] `(integration)` the migration creates all four tables with FKs to `wave` and `character`,
      the spell-group enum carrying an explicit `enumName` (gotcha #2), cascading on wave delete
- [x] `(unit)` an `fx.cd` frame maps to a `cast_event` with `words`, `cd_ms`, `gcd_ms` and `group`
      — `exori dir san` cd 4000 gcd 2000 group `attack`
- [x] `(unit)` an `fx.atk` frame maps to an `attack_tick` preserving a fractional interval such as
      1606.43 ms
- [x] `(unit)` `fx.xp` and `fx.gold` map to `yield_event` rows distinguished by kind; `fx.levelup`
      maps to a `levelup_event`
- [x] `(integration)` the migration creates `capture_member` with `resolved_by` and `vote_count`,
      unique on `(capture_id, member_id)`, cascading on capture delete
- [x] `(unit)` the cast vote resolves `slot 0 → paladin` and `slot 1 → druid` from co-timed
      `combatlog` vocations, and a window where two members act in the same instant casts no vote
- [x] `(unit)` the heal-target signal maps `targetId` to a character name via the co-timed
      `healOther {target, amount}`, and the levelup signal maps `memberId` to the co-timed log name
- [x] `(unit)` two signals disagreeing logs a warning through `new Logger(X.name)` with structured
      context and keeps the highest-vote mapping (non-negotiable 6)
- [x] `(unit)` a member no signal resolves is absent from `capture_member` and its `fx` rows load
      with a null `character_id`, not dropped
- [x] `(unit)` an unrecognised `fx` subtype is skipped without failing the load
- [x] `(integration)` a fixture capture with 8 `levelup` frames produces 8 `levelup_event` rows on
      their live waves
- [x] `(unit)` the four domain objects and their mappers import nothing from
      `config/database/schemas/` (gotcha #3)

## References
- `fx.cd` = `{slot, words, cd, group, gcd}`; `fx.atk` = `{memberId, cd}` — measured auto-attack
  interval, e.g. 1606.43 ms.
- Userscript v1.3.0 `fxDrop = ['effect','projectile','hit','death']` — a denylist, so an unknown new
  subtype survives and shows up in `stats.byFx`.
- Mid-capture state changes are real: 8 `levelup` frames in one 123-minute capture.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence, repository vs DAO.

## Implement with
`/api-feature`, tests via `/api-test`
