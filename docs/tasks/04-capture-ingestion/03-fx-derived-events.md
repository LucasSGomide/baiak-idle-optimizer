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
- **Back-end** — actor resolution: `fx` identifies the actor by `memberId`/`slot`, which resolves
  to a character via the capture's party. Verified: `exura sio` (slot 1) = 576 casts = 576
  `healOther`.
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
- [ ] `(integration)` the migration creates all four tables with FKs to `wave` and `character`,
      the spell-group enum carrying an explicit `enumName` (gotcha #2), cascading on wave delete
- [ ] `(unit)` an `fx.cd` frame maps to a `cast_event` with `words`, `cd_ms`, `gcd_ms` and `group`
      — `exori dir san` cd 4000 gcd 2000 group `attack`
- [ ] `(unit)` an `fx.atk` frame maps to an `attack_tick` preserving a fractional interval such as
      1606.43 ms
- [ ] `(unit)` `fx.xp` and `fx.gold` map to `yield_event` rows distinguished by kind; `fx.levelup`
      maps to a `levelup_event`
- [ ] `(unit)` an actor resolves from `memberId`/`slot` to the capture's party character
- [ ] `(unit)` an unrecognised `fx` subtype is skipped without failing the load
- [ ] `(integration)` a fixture capture with 8 `levelup` frames produces 8 `levelup_event` rows on
      their live waves
- [ ] `(unit)` the four domain objects and their mappers import nothing from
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
