# 31 — Remove the resist-conflict audit table

**Depends on:** — · **Status:** done · **Estimate:** 2

## Context
- `data/resist-table-conflicts.json` and the `resist_conflict` table audit a question that is
  closed. `docs/knowledge-base/wiki/10-hunts-e-monstros.md:72-128` records the resolution: `OVERRIDE` wins on the
  server, settled by a socket capture of 2,115 non-zero earth hits on a monster `BASE` calls immune
  (the 2026-07-25 Glooth baseline capture).
- Nothing reads it. The table is written by `monsters.seeder.ts:29` and never queried — no DAO, no
  use case, no endpoint. The only other mention is a doc comment at `target-context.util.ts:21`.
- It is not the tripwire it looks like. `scripts/extract_catalog.py:346-352` records only keys
  present in `BASE` and **absent** from `OVERRIDE`; a changed *value* is never flagged. The one
  class of divergence it detects is exactly the class the capture settled, and all 60 rows carry
  the same value, `100`.
- Roadmap 02 line 27 asked to "keep `resist-table-conflicts.json` as a seeded audit table". That
  item is `done`; this one supersedes that decision rather than editing its record.
- Cost of keeping it: a seeded table, a schema, a mapper, a source type and six touch points that
  every reader has to rule out before trusting the merged `monster_resist` row.

## Technical Details:
- **Data** — delete `data/resist-table-conflicts.json`.
- **Scripts** — drop the `disagree` computation and the fifth `write_text` in
  `scripts/extract_catalog.py:342-365`, plus `resist_conflicts=` from the stderr summary.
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
- **Docs** — delete the `data/resist-table-conflicts.json` row from the file table at
  `docs/knowledge-base/wiki/10-hunts-e-monstros.md:25`. Keep the ⚠️ section: the bestiary display-convention test and
  the "throw the element and read the wire" method are the evidence, not the artefact.

### Technical References:
- `docs/knowledge-base/wiki/10-hunts-e-monstros.md:72-128` — the investigation and its close.
- The 2026-07-25 Glooth baseline capture — the capture that settled it.
- `scripts/extract_catalog.py:342-365` — where the file is produced.
- `packages/api/src/config/database/seeders/reference/monsters.seeder.ts:29,129-140`.
- `packages/api/src/config/database/schemas/resist-conflict.schema.ts`.
- `docs/roadmap/02-reference-data-ingest.md:27` — the decision this supersedes.

## As built
- The plan listed six touch points; there was a seventh nobody had counted — `sourcesSha256`
  hashed `resistConflicts` alongside the other payloads. Dropping it changes the digest, so the
  next ingest inserts a fresh `game_snapshot` row rather than reusing the existing one. Harmless,
  but it is a snapshot boundary with no game change behind it.
- `_base_only` in the extractor's node script existed only to feed the `disagree` computation. The
  plan named the computation and the `write_text`; the payload key it read had to go with them.
- The "re-extract and diff" criterion could not be checked the way it was written. The bundle URL
  in `data/monsters.json` 404s and the live bundle is a newer game version — 352 monsters, not 276
  — so a re-run rewrites the data for reasons that have nothing to do with this item. Checked
  instead by running the old and the new script against the *same* bundle: identical but for the
  deleted file. Any future criterion of this shape wants the same treatment; the bundle is not a
  stable input.
- `docs/roadmap/44` cited `resist-conflict` as an existing input for damage prediction. Repointed
  at `monster_resist`, which is what it always meant — the merged row, not the audit of the merge.

## Blockers:
- The seeder integration tests run against a real Postgres via `@testcontainers/postgresql`, so
  `make check` (not `check-fast`) is the only thing that proves the drop migration and the reduced
  `monsters.seeder.integration.test.ts` agree — Docker has to be up to close this item.
