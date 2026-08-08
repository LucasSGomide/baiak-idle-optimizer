# 02 — Item catalog join on the boss catalog response

**Roadmap:** [55](../../roadmap/55-boss-drop-details-and-fixed-cards.md) · **Scope:** back-end · **Depends on:** —

## Context
- The drop table names an item and nothing else about it. Every one of the 754 distinct boss loot
  keys resolves to an `item` row — 0 misses against `data/items.json` — so the stats are already
  seeded and simply never joined.
- Inlining the item per loot row would repeat those 754 rows 2,498 times. A deduped top-level
  `items[]` is ~138 KB and the front-end looks the key up.
- This slice is the whole back-end half of the item detail feature; the hover card that renders it
  lands in 04.

## Technical details
- **Back-end** — `BossCatalogResponseDto` gains a deduped `items: BossLootItemResponseDto[]`, one
  row per distinct loot key across all 96 bosses (754 rows, ~138 KB). Ordered by `gameKey` so the
  response stays deterministic.
- **Back-end** — the item DTO carries `gameKey`, `slot`, `tier`, `vocs`, `level`, `atk`, `def`,
  `wt`, `twoHanded`, `range`, `value`, imbuement slots/categories, and `attrs: { key, value }[]`.
- **Back-end** — `vocs` and `slot` reuse the existing shared enums with their `enumName`
  (non-negotiable 3) — no new inline enum for either.
- **Back-end** — `BossCatalogDao` gains a fifth flat read: `item` joined to `item_attr` restricted
  to the keys `monster_loot` references, grouped in memory like the existing four
  (`boss-catalog.drizzle.dao.ts:46-49`).
- **Back-end** — `item_attr` is read instead of the `skills` / `absorb` / `bonus` jsonb — the rows
  are already dotted-path key/value, so neither side walks a blob.
- **Back-end** — the DAO is read-only and returns flat rows; grouping and domain shaping stay out
  of it (non-negotiable 7).
- **Back-end** — regenerate the OpenAPI document and the web client (`make codegen`).

## Acceptance criteria
- [x] `(integration)` the DAO's item read returns one row per distinct key referenced by
      `monster_loot`, with no key appearing twice
- [x] `(integration)` an item with several `item_attr` rows comes back with all of them, keyed by
      the dotted path
- [x] `(integration)` an item referenced by two different bosses appears exactly once in `items`
- [x] `(integration)` `items` is ordered by `gameKey` across two consecutive calls
- [x] `(unit)` the mapper builds `BossLootItemResponseDto` without importing a Drizzle schema
      (gotcha #3)
- [x] `(unit)` `slot` and `vocs` on the item DTO use the shared enums with their `enumName`
      (non-negotiable 3)
- [x] `(unit)` an item with no `slot`, no `vocs` and only a `value` maps to a DTO whose optional
      stat fields are absent rather than zero
- [x] `(manual)` `make codegen-check` passes with the regenerated `openapi.json` and web client
      committed

## References
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts`
- `packages/api/src/entry-point/http/mapper/boss-catalog.mapper.ts`
- `packages/api/src/application/dao/boss-catalog.dao.ts`
- `packages/api/src/infrastructure/dao/boss-catalog.drizzle.dao.ts`
- `packages/api/src/config/database/schemas/item.schema.ts`
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md)
- [docs/gotchas.md](../../gotchas.md) — #2 (`enumName`), #3 (no Drizzle in domain/DTO mapping)

## Implement with
`/api-feature`
