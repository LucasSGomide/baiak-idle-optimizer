# 02 — Snapshot child tables and build-hash persistence

**Roadmap:** [03](../../roadmap/03-character-snapshots.md) · **Scope:** back-end · **Depends on:** —

## Context
- Roadmap 01 created `character`, `character_snapshot` (with `build_hash` and `volatile`) and
  `snapshot_stat`. This slice adds the child tables that make a snapshot immutable proof of a
  build, plus the repository that writes the whole aggregate and dedupes unchanged builds.

## Technical details
- **Database** — new tables: `snapshot_talent(snapshot_id, node_id, rank)`,
  `snapshot_equipment(snapshot_id, slot, item_id, tier)`,
  `snapshot_equipment_attr(snapshot_equipment_id, rarity_attribute_id, level)`,
  `snapshot_imbuement(snapshot_equipment_id, imbuement_id, tier, ms_remaining)`.
- **Database** — attrs and imbuements hang off `snapshot_equipment`, not the snapshot directly —
  they belong to the piece. All children cascade on snapshot delete.
- **Database** — FKs into reference tables (`talent_node`, `item`, `rarity_attribute`,
  `imbuement`) — a snapshot can only reference known reference rows.
- **Back-end** — `build_hash` = sha256 over canonical `(vocation, sorted node ranks, equipment
  item+tier+attrs, imbuement ids+tiers)`. `ms_remaining` and everything in `volatile` (`exp`,
  `gold`, `stamina`) stay outside the hash.
- **Back-end** — dedupe rule: if the character's most recent snapshot has the same `build_hash`,
  no new row is inserted; the existing row's `volatile` and imbuement `ms_remaining` are refreshed
  instead. A changed build always inserts — snapshots are never overwritten across builds.
- **Back-end** — domain snapshot aggregate maps to/from rows without importing Drizzle schemas
  (non-negotiable 1 / gotcha #3); the repository writes the aggregate in one transaction.

## Acceptance criteria
- [ ] `(integration)` the migration creates the four child tables; deleting a `character_snapshot`
      cascades to all of them
- [ ] `(integration)` a `snapshot_talent` row referencing an unknown `talent_node` is rejected
- [ ] `(integration)` persisting a snapshot writes the snapshot row plus its talent, equipment,
      equipment-attr and imbuement rows in one transaction
- [ ] `(integration)` persisting the same build twice leaves one snapshot row, with `volatile` and
      `ms_remaining` refreshed to the second capture's values
- [ ] `(integration)` a changed talent rank produces a second snapshot row and both are retained
- [ ] `(unit)` `build_hash` is order-independent — permuting node ranks or equipment entries yields
      the same hash
- [ ] `(unit)` changing `ms_remaining` or any volatile field does not change `build_hash`
- [ ] `(unit)` the snapshot domain aggregate and its mapper import nothing from
      `config/database/schemas/` (gotcha #3)

## References
- `packages/api/src/config/database/schemas/character.schema.ts` — the existing parent tables.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence, repository vs DAO.
- `.claude/skills/api-test/references/integration.md` — harness usage, `truncateAll` between tests.

## Implement with
`/api-feature`, tests via `/api-test`
