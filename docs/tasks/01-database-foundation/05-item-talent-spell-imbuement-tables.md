# 05 — Item, talent, spell and imbuement tables

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** 03

## Context
- The remaining reference tables describe what a character can equip, learn and imbue. They share no
  foreign keys with the monster cluster, so they ship as their own slice and can be built in
  parallel with task 04.

## Technical details
- **Database** — reference tables in this slice: `item`, `item_attr`, `talent_node`,
  `talent_node_effect`, `spell`, `imbuement`.
- **Database** — surrogate `bigint` PKs everywhere; natural game keys are **unique constraints, not
  primary keys**, so a later multi-account migration is additive.
- **Database** — `item` uses the `EquipSlot` and `Tier` enums, `imbuement` uses `ImbuementTier`,
  `talent_node` uses `Vocation` — all from task 03, never redeclared (gotcha #2).
- **Database** — `item` must hold the full extracted shape roadmap 02 will load: `slot`, `vocs`,
  `level`, `atk`, `def`, `wt`, `absorb`, `skills`, `imb {slots, cats}`, `augments`, `elementalBond`,
  `twoHanded`, `range`, `ammoType`, `manaShot`, `hitChance`, `reflect`, `cleave`, `moveSpeed`.
  Scalar where scalar, jsonb where the shape is nested.
- **Database** — `talent_node` covers ~400 nodes across five vocations; `nodes.json` keys vocations
  `K P S D M`, mapped onto the `Vocation` enum values at ingest, not in the schema.
- **Database** — reference rows carry `first_seen_snapshot_id` / `last_seen_snapshot_id` FKs to
  `game_snapshot`, matching task 04. Roadmap 02 depends on these columns existing.
- **Back-end** — schemas in `config/database/schemas/`, never imported by `domain/`. Register the new
  modules explicitly in the harness `schema` object (no barrels).
- **Deferred on purpose** — no seeders, no row data. Spells and imbuements are not in the bundle
  extraction yet (roadmap 02 blocker); the tables exist regardless so the schema is complete.

## Acceptance criteria
- [x] `(integration)` the migration creates `item`, `talent_node`, `spell` and `imbuement` each with
      a unique constraint on their natural game key and a surrogate `bigint` PK
- [x] `(integration)` upserting the same item natural key twice leaves one row with the second row's
      values
- [x] `(integration)` an `item` round-trips every nested field (`absorb`, `skills`, `imb`,
      `augments`) with its JSON structure intact
- [x] `(integration)` deleting an `item` cascades to `item_attr`, and deleting a `talent_node`
      cascades to `talent_node_effect`
- [x] `(integration)` an `item.slot` value outside the `EquipSlot` enum is rejected by Postgres
- [x] `(unit)` no file under `domain/` imports from `config/database/schemas/` (gotcha #3)

## References
- `docs/gotchas.md` #2 (`enumName` — `EquipSlot`, `Tier`, `ImbuementTier`, `Vocation` are reused,
  never redeclared), #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence.
- `.claude/skills/api-test/references/integration.md` — harness usage, `truncateAll` between tests.
- `docs/roadmap/02-reference-data-ingest.md` — the extracted `item` shape and node counts this
  schema must accommodate.

## Implement with
`/api-feature`, tests via `/api-test`
