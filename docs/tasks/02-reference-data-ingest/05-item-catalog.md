# 05 — Item catalog and flattened attributes

**Roadmap:** [02](../../roadmap/02-reference-data-ingest.md) · **Scope:** back-end · **Depends on:** 01, 03

## Context
- 9,760 items with the widest shape in the catalog — the gear planner, the imbuement planner and
  loot valuation all read them. It is also what closes the loop on monster loot: coverage is
  1,235/1,235 today and a regression must fail the build.

## Technical details
- **Database** — populate `item` (9,760) from `data/items.json`, upserted by `game_key` (the item's
  display name, e.g. `falcon battleaxe`). The table already exists.
- **Database** — `item` keeps the full extracted shape: `slot`, `vocs`, `level`, `atk`, `def`,
  `wt`, `absorb`, `skills`, `imb {slots, cats}`, `augments`, `elementalBond`, `twoHanded`, `range`,
  `ammoType`, `manaShot`, `hitChance`, `reflect`, `cleave`, `moveSpeed`. Scalar columns where the
  source is scalar, `jsonb` where it is nested — the schema already encodes which is which.
- **Back-end** — the source shape is sparse: most entries carry a handful of keys (`gold coin` is
  `{ value, color, abbr }`). Everything absent stays null; do not invent defaults.
- **Back-end** — `imb: { slots, cats }` splits into the `imb_slots` and `imb_cats` columns.
  `vocs` and `elemental_bond` map onto the existing `vocationEnum` / `elementEnum` — one explicit
  `enumName` per enum, no second declaration (gotcha #2).
- **Database** — `item_attr` flattens the nested stat blocks into queryable rows keyed by the dotted
  path in the source: `absorb.energy`, `skills.melee`, `bonus.lifeLeech`. The `jsonb` columns stay
  the verbatim source; these rows are what a stat query joins against.
- **Seeders** — `config/database/seeders/reference/items.seeder.ts`, appended explicitly to the
  `seeders` list — barrels are banned. Insert in batches; a single 9,760-row statement is not the
  goal, a completed run is.
- **Back-end** — `first_seen_snapshot_id` on insert only, `last_seen_snapshot_id` on every run.

## Acceptance criteria
- [x] `(integration)` seeding inserts 9,760 `item` rows and re-running leaves the count unchanged
- [x] `(integration)` an item with nested `absorb` / `skills` blocks reads back the verbatim `jsonb`
      **and** one `item_attr` row per leaf, keyed by its dotted path
- [x] `(integration)` an item carrying `imb` reads back `imb_slots` and `imb_cats`, and one carrying
      `vocs` / `elementalBond` reads back the enum values
- [x] `(integration)` a sparse item (`gold coin`) reads back with only its three source fields set
      and no `item_attr` rows
- [x] `(integration)` every distinct `monster_loot.item_key` resolves to an `item.game_key` —
      1,235/1,235, no orphans
- [x] `(unit)` the mapper builds the domain item from a parsed `items.json` entry without importing
      the Drizzle schema (gotcha #3)

## References
- `data/items.json` — 9,760 entries, sparse shape.
- `packages/api/src/config/database/schemas/item.schema.ts` — the full column list and the
  `item_attr` dotted-path contract.
- `scripts/extract_catalog.py` — locates tables by code shape, never by variable name or offset.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `wiki/08-equipamentos.md` — what the stat blocks mean.

## Implement with
`/api-feature`, tests via `/api-test`
