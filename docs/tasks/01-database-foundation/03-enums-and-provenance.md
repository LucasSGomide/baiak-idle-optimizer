# 03 — Shared pgEnums and the `game_snapshot` provenance table

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** 02

## Context
- The six enums are referenced by table slices that are otherwise independent, and gotcha #2 demands
  one shared `enumName` per enum. Declaring them once here — with the provenance table every
  reference row will point at — is what lets 04–07 be built in any order.

## Technical details
- **Database** — every exposed enum gets an explicit `enumName` (gotcha #2), declared once as a
  Drizzle `pgEnum` and shared across all usages: `Vocation`, `Element`, `EquipSlot`,
  `CombatEventKind`, `Tier`, `ImbuementTier`.
- **Database** — the value sets are fixed:
  - `Vocation`: `knight, paladin, sorcerer, druid, monk` (`nodes.json` keys them `K P S D M`).
  - `Element`: exactly seven — `physical, energy, earth, fire, ice, holy, death`.
  - `EquipSlot`: `weapon, ammo, shield, helmet, armor, legs, boots, amulet, ring` observed in
    `characters.list`, plus `trinket` which exists in `items.json`.
- **Database** — provenance: `game_snapshot` (bundle url + sha256, `fetched_at`, `monster_mult`
  jsonb, `active_events` jsonb). Reference rows are upserted by natural game key; only
  `game_snapshot` accumulates.
- **Database** — `monster_mult` and `active_events` store `adminConfig.monsterMult` and
  `adminConfig.events` from `data/server-config.json` **verbatim**, no reshaping.
- **Database** — surrogate `bigint` PK; `sha256` is unique so re-ingesting an unchanged bundle is
  detectable.
- **Back-end** — schemas live in `config/database/schemas/`, never imported by `domain/`. Register
  the new modules in the harness `schema` object (no barrels).
- **Deferred on purpose** — `entry-point/http/decorator/api-enums.decorator.ts` (the composite
  `@ApiProperty({ enumName }) + @IsEnum` wrapper that `docs/architecture-api.md` requires) is **not**
  written here: there are no DTOs yet, so it would have zero call sites. It is due with the first
  DTO that exposes any of these enums, and must wrap all of them at that point.

## Acceptance criteria
- [ ] `(integration)` the migration creates all six Postgres enum types under their explicit
      `enumName`, with exactly the value sets listed above
- [ ] `(integration)` the migration creates `game_snapshot` with a unique constraint on `sha256`
- [ ] `(integration)` inserting a `game_snapshot` with a `monster_mult` object reads back the same
      JSON structure, key for key
- [ ] `(integration)` inserting a second `game_snapshot` with a duplicate `sha256` is rejected
- [ ] `(unit)` no file under `domain/` imports from `config/database/schemas/` (gotcha #3)

## References
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `docs/architecture-api.md` — Persistence, OpenAPI (the enum decorator rule this slice defers).
- `docs/naming.md` — schema file naming.
- `data/server-config.json` — shape of `adminConfig.monsterMult` and `adminConfig.events`.
- Drizzle `pgEnum` + `drizzle-kit generate`.

## Implement with
`/api-feature`, tests via `/api-test`
