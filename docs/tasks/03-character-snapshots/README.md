# 03 — Character snapshots and stat flattening

Tasks for [roadmap 03](../../roadmap/03-character-snapshots.md).

Tasks 01 (game API client) and 02 (snapshot child tables + build-hash persistence) are independent
and can land in either order; 03 wires them together behind the `character:snapshot` use case, and
04 derives the `snapshot_stat` vector from what 03 persists. The read path is separate: 05 exposes
stored snapshots over HTTP and 06 renders them, neither touching the game API.

Roadmap 01 already created `character`, `character_snapshot` and `snapshot_stat`, so task 02's
migration covers only the four child tables (`snapshot_talent`, `snapshot_equipment`,
`snapshot_equipment_attr`, `snapshot_imbuement`).

One thing is deliberately out of scope, blocked upstream: **`source = imbuement` stat rows** cannot
be produced until imbuement effect values are seeded (roadmap 02 gap — `wiki/03-imbuements.md` is
still prose). Task 04 skips imbuements without failing and keeps the source in the vocabulary.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-trpc-characters-client.md) | tRPC client for `characters.list` | back-end | — | 6/6 | done |
| [02](02-snapshot-tables-and-persistence.md) | Snapshot child tables and build-hash persistence | back-end | — | 8/8 | done |
| [03](03-character-snapshot-cli.md) | `character:snapshot` CLI command | back-end | 01, 02 | 5/5 | done |
| [04](04-stat-flattening-service.md) | Stat flattening service | back-end | 03 | 8/8 | done |
| [05](05-snapshot-read-endpoint.md) | Snapshot read endpoint | back-end | 02 | 6/6 | done |
| [06](06-character-state-panel.md) | Read-only character state panel | front-end | 05 | 0/5 | blocked |

Task 06 is **blocked before scaffolding**: `packages/web` does not exist yet and
`docs/architecture-web.md` is still a proposal pending approval — the task file itself says to flag
that instead of scaffolding. Approving the web architecture doc unblocks it.

Two implementation decisions worth knowing, both documented in code:

- `snapshot_imbuement` FKs into `imbuement`, which has no seeder (roadmap 02 gap). The repository
  **get-or-creates** name+tier imbuement rows (null effect values) for imbuements observed on a
  character — the FK stays honest without inventing effect data.
- On the dedupe path, `captured_at` is refreshed along with `volatile` — the row reads as "this
  build, last verified then".
