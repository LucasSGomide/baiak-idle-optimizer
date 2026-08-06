# 01 — Drop resist_conflict from the API

**Roadmap:** [31](../../roadmap/31-remove-resist-conflict-audit-table.md) · **Scope:** back-end · **Depends on:** —

## Context
- The `resist_conflict` table audits a closed question. `docs/knowledge-base/wiki/10-hunts-e-monstros.md:72-128`
  records the resolution: `OVERRIDE` wins on the server, settled by a socket capture of 2,115
  non-zero earth hits on a monster `BASE` calls immune (the 2026-07-25 Glooth baseline capture).
- Nothing reads it. The table is written by `monsters.seeder.ts:29` and never queried — no DAO, no
  use case, no endpoint. The only other mention is a doc comment at `target-context.util.ts:21`.
- It is not the tripwire it looks like. The producer records only keys present in `BASE` and
  **absent** from `OVERRIDE`; a changed *value* is never flagged. The one class of divergence it
  detects is exactly the class the capture settled, and all 60 rows carry the same value, `100`.
- This slice takes the API off the table and off the JSON file, so the next task can delete the
  artefact and its producer without leaving the seeder reading a missing file.
- Cost of keeping it: a seeded table, a schema, a mapper, a source type and six touch points that
  every reader has to rule out before trusting the merged `monster_resist` row.

## Technical details
- **Database** — new migration dropping `resist_conflict`; delete
  `schemas/resist-conflict.schema.ts` and its re-export in `database.schema.ts:14,29`. Leave
  migration `0006_resist_conflict.sql` untouched — migrations are append-only history.
- **Seeders** — remove `SourceResistConflict`/`SourceResistConflicts` and the `resistConflicts`
  field from `reference-source.type.ts`, the read at `reference-source.util.ts:36`,
  `toResistConflictValues` + `ResistConflictValues` from `reference/monster.mapper.ts`,
  `replaceResistConflicts` from `reference/monsters.seeder.ts`, and the argument at
  `game-snapshot.seeder.ts:64`.
- **Back-end** — reword the comment at `target-context.util.ts:21` so it cites the capture as the
  evidence instead of the discarded table.
- **Tests** — drop the `toResistConflictValues` describe in `monster.mapper.test.ts:126-144`, the
  fixture in `game-snapshot.seeder.test.ts:21`, and the `resistConflict` queries in
  `monsters.seeder.integration.test.ts:74-78,116,126`. **Keep** the test at line 52 — "dragon fire
  resist reads back as 0, the OVERRIDE resolution" — it is the regression guard that matters and it
  never touched the audit table.
- **Blocker** — the seeder integration tests run against a real Postgres via
  `@testcontainers/postgresql`, so `make check` (not `check-fast`) is the only thing that proves the
  drop migration and the reduced `monsters.seeder.integration.test.ts` agree. Docker has to be up.

## Acceptance criteria
- [ ] `(integration)` after migrations run, `resist_conflict` does not exist in the database
- [ ] `(manual)` the drop lands as a new migration file and `0006_resist_conflict.sql` is unchanged —
      migrations are append-only history
- [ ] `(unit)` `database.schema.ts` no longer imports or re-exports `resist-conflict.schema.ts`, and
      the file is gone
- [ ] `(integration)` the monsters seeder completes without `data/resist-table-conflicts.json` being
      read, and `monster_resist` is populated as before
- [ ] `(integration)` dragon fire resist still reads back as 0 — the `OVERRIDE` resolution — with the
      existing guard test unchanged
- [ ] `(unit)` `reference/monster.mapper.ts` exports no `toResistConflictValues` and no
      `ResistConflictValues`, and its remaining mappers still map rows without importing a Drizzle
      schema (gotcha #3)
- [ ] `(unit)` `game-snapshot.seeder.test.ts` passes with no `resistConflicts` fixture
- [ ] `(manual)` `target-context.util.ts:21` cites the 2026-07-25 Glooth capture, not the table

## References
- `docs/knowledge-base/wiki/10-hunts-e-monstros.md:72-128` — the investigation and its close.
- The 2026-07-25 Glooth baseline capture — the capture that settled it.
- `packages/api/src/config/database/seeders/reference/monsters.seeder.ts:29,129-140`.
- `packages/api/src/config/database/schemas/resist-conflict.schema.ts`.
- `docs/roadmap/02-reference-data-ingest.md:27` — the decision this supersedes.
- [docs/architecture-api.md](../../architecture-api.md), [docs/gotchas.md](../../gotchas.md) — #3
  (domain objects never import Drizzle schemas).

## Implement with
`/api-feature`
