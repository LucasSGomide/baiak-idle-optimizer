# 06 — Character, snapshot and stat tables

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** 03

## Context
- The first owned tables: characters the user actually plays, point-in-time snapshots of them, and
  the flattened stats derived from each snapshot. Unlike reference tables these accumulate — a
  snapshot is never upserted over.

## Technical details
- **Database** — owned tables in this slice: `character`, `character_snapshot`, `snapshot_stat`.
- **Database** — surrogate `bigint` PKs everywhere. `character` carries a natural key as a **unique
  constraint, not a primary key**, so a later multi-account migration is additive — the account
  column is added beside it rather than replacing the PK.
- **Database** — `character` uses the `Vocation` enum from task 03, never redeclared (gotcha #2).
- **Database** — `character_snapshot` accumulates: one row per capture of a character's state, with
  `captured_at` and an FK to `game_snapshot` so a snapshot is judged against the server state that
  was live when it was taken.
- **Database** — `snapshot_stat` is the flattened per-snapshot stat rows; it is derived data and
  hangs off `character_snapshot` by FK.
- **Back-end** — schemas in `config/database/schemas/`, never imported by `domain/`. Register the new
  modules explicitly in the harness `schema` object (no barrels).
- **Deferred on purpose** — no ingest, no flattening logic, no domain objects. Populating these
  tables is roadmap 03.

## Acceptance criteria
- [x] `(integration)` the migration creates `character` with a unique constraint on its natural key
      and a surrogate `bigint` PK
- [x] `(integration)` two `character_snapshot` rows for the same character are both retained —
      snapshots accumulate rather than upsert
- [x] `(integration)` a `character_snapshot` referencing a non-existent `game_snapshot` is rejected
- [x] `(integration)` deleting a `character_snapshot` cascades to its `snapshot_stat` rows
- [x] `(unit)` no file under `domain/` imports from `config/database/schemas/` (gotcha #3)

## References
- `docs/gotchas.md` #2 (`enumName` — `Vocation` is reused, never redeclared), #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence.
- `.claude/skills/api-test/references/integration.md` — harness usage, `truncateAll` between tests.
- Vocations: `knight, paladin, sorcerer, druid, monk`.
- `docs/roadmap/03-character-snapshots.md` consumes these tables.

## Implement with
`/api-feature`, tests via `/api-test`
