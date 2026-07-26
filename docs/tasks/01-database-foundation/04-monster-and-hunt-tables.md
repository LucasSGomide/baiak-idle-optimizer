# 04 — Monster and hunt reference tables

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** 03

## Context
- Monsters, their resists and loot, and the hunts that contain them form one join cluster with
  natural game keys like `glooth_bandit` and `troll_cave`. They ship together because their foreign
  keys point at each other.

## Technical details
- **Database** — reference tables in this slice: `monster`, `monster_resist`, `monster_loot`,
  `hunt`, `hunt_monster`.
- **Database** — surrogate `bigint` PKs everywhere; natural game keys (`troll_cave`,
  `glooth_bandit`) are **unique constraints, not primary keys**, so a later multi-account migration
  is additive.
- **Database** — `monster_resist` keys on the `Element` enum from task 03; a monster has one row per
  element.
- **Database** — `monster_loot` references an item by its natural key, not by FK — the `item` table
  lands in task 05 and neither slice may block the other. Roadmap 02 resolves the reference at
  ingest time.
- **Database** — reference rows carry `first_seen_snapshot_id` / `last_seen_snapshot_id` FKs to
  `game_snapshot`, so a monster or hunt removed from the game is detectable without versioning the
  table. Roadmap 02 depends on these columns existing.
- **Database** — reference rows are upserted by natural game key; only `game_snapshot` accumulates.
- **Back-end** — schemas in `config/database/schemas/`, never imported by `domain/`. Register the new
  modules explicitly in the harness `schema` object (no barrels).
- **Deferred on purpose** — no seeders and no row data. Populating 276 monsters, 1,235 loot refs and
  60 hunts is roadmap 02.

## Acceptance criteria
- [ ] `(integration)` the migration creates `monster` and `hunt` each with a unique constraint on
      their natural game key and a surrogate `bigint` PK
- [ ] `(integration)` upserting the same monster natural key twice leaves one row with the second
      row's values
- [ ] `(integration)` inserting two `monster_resist` rows for the same monster and element is
      rejected
- [ ] `(integration)` deleting a `monster` cascades to its `monster_resist`, `monster_loot` and
      `hunt_monster` rows
- [ ] `(integration)` a `first_seen_snapshot_id` that references no `game_snapshot` row is rejected
- [ ] `(unit)` no file under `domain/` imports from `config/database/schemas/` (gotcha #3)

## References
- `docs/gotchas.md` #2 (`enumName` — `Element` is reused here, never redeclared), #3 (domain ≠
  schema).
- `docs/architecture-api.md` — Persistence.
- `.claude/skills/api-test/references/integration.md` — harness usage, `truncateAll` between tests.
- `docs/roadmap/02-reference-data-ingest.md` consumes these tables; row counts there are the sanity
  check on this schema, not a deliverable of this slice.
- Storage is local disk, so there is no hard size ceiling; roadmap 04's row-volume budget still
  applies as a sanity check on query cost.

## Implement with
`/api-feature`, tests via `/api-test`
