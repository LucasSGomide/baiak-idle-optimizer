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
| [01](01-trpc-characters-client.md) | tRPC client for `characters.list` | back-end | — | 0/6 | not-started |
| [02](02-snapshot-tables-and-persistence.md) | Snapshot child tables and build-hash persistence | back-end | — | 0/8 | not-started |
| [03](03-character-snapshot-cli.md) | `character:snapshot` CLI command | back-end | 01, 02 | 0/5 | not-started |
| [04](04-stat-flattening-service.md) | Stat flattening service | back-end | 03 | 0/8 | not-started |
| [05](05-snapshot-read-endpoint.md) | Snapshot read endpoint | back-end | 02 | 0/6 | not-started |
| [06](06-character-state-panel.md) | Read-only character state panel | front-end | 05 | 0/5 | not-started |
