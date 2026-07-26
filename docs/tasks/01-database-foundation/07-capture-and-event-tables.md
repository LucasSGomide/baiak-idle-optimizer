# 07 — Capture, wave and combat/cast event tables

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** 03

## Context
- The highest-volume owned tables: a capture file, the waves it segments into, and the per-event
  rows hanging off each wave. They are the schema every analytics feature queries, so the grain and
  the indexes matter more here than anywhere else in roadmap 01.

## Technical details
- **Database** — owned tables in this slice: `capture`, `wave`, `combat_event`, `cast_event`.
- **Database** — surrogate `bigint` PKs everywhere. `capture` keys on the file sha256 as a unique
  constraint, so loading the same file twice is rejected rather than duplicated.
- **Database** — `combat_event` uses the `CombatEventKind` enum (`dealt | taken | healOther |
  healSelf | potion`) and the `Element` enum, both from task 03, never redeclared (gotcha #2).
- **Database** — grain: `capture` → `wave(capture_id, cycle, wave_no, is_boss, started_at,
  ended_at)` → events. Roughly 500 waves per 2-hour capture.
- **Database** — `combat_event(wave_id, character_id, kind, foe_name, monster_id, element, amount,
  hp, mana, crit, fatal, killed, at)`; `cast_event(wave_id, character_id, words, cd_ms, gcd_ms,
  group, at)`. `foe_name` is the display name and `monster_id` the resolved FK — both are kept,
  because resolution can fail on boss variants.
- **Database** — `character_id` is nullable-tolerant at the schema level only where the source
  genuinely cannot resolve an actor; the game forbids two characters of the same vocation in one
  party, so vocation-only attribution resolves in practice.
- **Database** — volume budget: ~28k rows/hour of play, 100 hours ≈ 2.8M rows. Storage is local disk
  so there is no hard ceiling, but this is the sanity check on index choice and query cost.
- **Back-end** — schemas in `config/database/schemas/`, never imported by `domain/`. Register the new
  modules explicitly in the harness `schema` object (no barrels).
- **Deferred on purpose** — no NDJSON parser, no CLI loader, no wave segmentation logic; that is
  roadmap 04, which also adds `attack_tick`, `yield_event` and `levelup_event`.

## Acceptance criteria
- [ ] `(integration)` the migration creates `capture` with a unique constraint on the file sha256
      and a surrogate `bigint` PK
- [ ] `(integration)` inserting a second `capture` with the same sha256 is rejected
- [ ] `(integration)` deleting a `capture` cascades to its `wave` rows and on to their
      `combat_event` and `cast_event` rows
- [ ] `(integration)` a `combat_event.kind` outside the `CombatEventKind` enum is rejected by
      Postgres
- [ ] `(integration)` querying events for one wave uses the `wave_id` index rather than a sequential
      scan, asserted via `EXPLAIN` on a seeded table
- [ ] `(unit)` no file under `domain/` imports from `config/database/schemas/` (gotcha #3)

## References
- `docs/gotchas.md` #2 (`enumName` — `CombatEventKind` and `Element` are reused, never redeclared),
  #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence.
- `.claude/skills/api-test/references/integration.md` — harness usage, `truncateAll` between tests.
- `docs/roadmap/04-capture-ingestion.md` — column shapes, wave segmentation and the volume budget
  this schema is sized against.

## Implement with
`/api-feature`, tests via `/api-test`
