# 01 — `db:seed:reference` CLI and the game snapshot run

**Roadmap:** [02](../../roadmap/02-reference-data-ingest.md) · **Scope:** back-end · **Depends on:** —

## Context
- Roadmap 01 created every reference table but loads nothing. This slice builds the command that
  runs the load and the provenance row every later seeder points at, so 02–06 each add one seeder
  to an existing, tested pipeline instead of inventing their own entry point.

## Technical details
- **Back-end** — CLI command `db:seed:reference` under `entry-point/cli/`, idempotent, safe to
  re-run after every game deploy. Boot via `NestFactory.createApplicationContext` (no HTTP server),
  add a `db:seed:reference` script to `packages/api/package.json` and a `make` target.
- **Back-end** — the fetch step reads the **committed `data/*.json`**. Re-running the Python bundle
  extraction is out of scope: the roadmap's own blocker ("Python or TypeScript") is unresolved, and
  both paths must produce the same seeder input anyway. The seeders take parsed JSON, never a file
  path, so swapping the source later touches only this command.
- **Database** — one `game_snapshot` row per ingest run: `bundle_url`, `sha256`, `monster_mult`,
  `active_events`, `fetched_at`. The table already exists; this slice writes to it.
- **Back-end** — `bundle_url` and `_fetched` come from the `_source` / `_fetched` keys the extractor
  writes into `data/*.json`; `monster_mult` and `active_events` are `adminConfig.monsterMult` and
  `adminConfig.events` from `data/server-config.json`, stored **verbatim**, no reshaping.
- **Back-end** — `sha256` is computed over the concatenated source JSON payloads. Re-running with an
  unchanged bundle must **reuse** the existing snapshot row, not insert a second one — the unique
  constraint on `sha256` is the guard, and hitting it is a normal path, not an error.
- **Back-end** — the resolved snapshot id is passed to every seeder as `first_seen_snapshot_id` on
  insert and `last_seen_snapshot_id` on both insert and update. Extend the `Seeder` signature in
  `config/database/seeders/static-data.seeder.ts` to carry it; the seeder list stays empty here.
- **Back-end** — no `console.*`; construct `new Logger(...)` and log a structured summary
  (`{ snapshotId, reused, seeders }`) at the end of the run (non-negotiable #6).

## Acceptance criteria
- [x] `(integration)` running the seed command against an empty database inserts exactly one
      `game_snapshot` row carrying the bundle URL, sha256 and `fetched_at` from the source JSON
- [x] `(integration)` `monster_mult` and `active_events` read back key-for-key identical to
      `adminConfig.monsterMult` / `adminConfig.events` in `data/server-config.json`
- [x] `(integration)` running the command twice over unchanged sources leaves one `game_snapshot`
      row and the second run reports the snapshot as reused
- [x] `(integration)` changing any source payload produces a second `game_snapshot` row with a
      different sha256
- [x] `(unit)` the sha256 is stable across key ordering differences in the parsed source objects
- [x] `(unit)` the command reads its database URL through the config module, never `process.env`
      (non-negotiable #4)

## References
- `docs/architecture-api.md` — entry points, dependency direction.
- `docs/gotchas.md` #6 (env vars via the config module), and non-negotiable #6 (no `console.*`).
- `packages/api/src/config/database/schemas/game-snapshot.schema.ts` — the target table.
- `packages/api/src/config/database/seeders/static-data.seeder.ts` — `Seeder` / `runSeeders`.
- `packages/api/src/config/environment.config.ts` — `loadEnvironment()` for non-Nest processes.
- `data/server-config.json` — `adminConfig.monsterMult`, `adminConfig.events`, `_fetched`.
- `scripts/fetch_server_config.py` — how those keys are fetched today.

## Implement with
`/api-feature`, tests via `/api-test`
