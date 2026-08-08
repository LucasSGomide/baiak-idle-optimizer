# 55 — Boss drop details and fixed-height cards

**Depends on:** 02, 37 · **Status:** in-progress · **Estimate:** 4

## Context
- 47 fixed the collapsed card at `min-h-[50rem]` and let the expanded one grow
  (`boss-card.component.tsx:34`). Expanding still staggers the grid, and the height is a hardcoded
  measurement whose own comment admits it goes stale. A fixed card with the loot scrolling inside
  removes both.
- The drop table names an item and nothing else about it. Every one of the 754 distinct boss loot
  keys resolves to an `item` row — 0 misses against `data/items.json` — so the stats are already
  seeded and simply never joined. `BossLootResponseDto` says the key is "never joined to the item
  catalog"; that is what changes.
- `formatChance` (`boss-format.util.ts:56`) refuses a percentage because the denominator "is not
  documented anywhere". The data settles it: of 5,311 loot rows in `data/monsters.json`, 344 sit at
  exactly `100000` and are the guaranteed coin drops, nothing lands between `100001` and the single
  non-boss outlier (`werefox` gold coin, `405000`). Boss loot maxes at exactly `100000`.
  `chance / 1000` is the percent, so no tier scale is needed.
- `Chance` and `Max` come out of the table. `maxAmount` stays in the DTO and stops being rendered —
  a deliberate call, not a gap.

## Technical Details:
- **Back-end** — `BossLootResponseDto` gains `dropPercent: number` (`chance / 1000`, mapped in
  `boss-catalog.mapper.ts`). `chance` stays so the source figure remains inspectable, and its
  "never joined" comment is rewritten.
- **Back-end** — `BossCatalogResponseDto` gains a deduped `items: BossLootItemResponseDto[]`, one
  row per distinct loot key across all 96 bosses (754 rows, ~138 KB — inlining per loot row would
  repeat them 2,498 times). Ordered by `gameKey` so the response stays deterministic.
- **Back-end** — the item DTO carries `gameKey`, `slot`, `tier`, `vocs`, `level`, `atk`, `def`,
  `wt`, `twoHanded`, `range`, `value`, imbuement slots/categories, and `attrs: { key, value }[]`.
  `vocs` and `slot` reuse the existing shared enums with their `enumName` (non-negotiable 3).
- **Back-end** — `BossCatalogDao` gains a fifth flat read: `item` joined to `item_attr` restricted
  to the keys `monster_loot` references, grouped in memory like the existing four
  (`boss-catalog.drizzle.dao.ts:46-49`). `item_attr` is read instead of the `skills` / `absorb` /
  `bonus` jsonb — the rows are already dotted-path key/value, so neither side walks a blob.
- **Dependencies** — add `@radix-ui/react-hover-card` and a `shared/ui/hover-card.tsx` over it.
  Tooltip is the wrong component for a stat block; the Radix jsdom shims in `vitest.setup.ts:56-74`
  already cover the primitive family.
- **Front-end** — `BossCard` loses `isExpanded`, the `Show all N drops` button and
  `RAREST_DROP_COUNT`. `COLLAPSED_HEIGHT` becomes one fixed card height (~`34rem`, tuned on
  screen); the loot section is the only `overflow-y-auto` region and fills the space left over.
  Header, stats, resists, deals and summons stay pinned, so a card that summons just gets a shorter
  loot box.
- **Front-end** — the drop table becomes a `<ul>` of sprite + item name, still rarest-first as the
  API ordered it. The `Table` components come out of the card.
- **Front-end** — new `item-details.component.tsx` inside `features/boss`, rendered in the hover
  card: sprite, name, slot, vocation, level, tier badge, stat block, flattened attributes,
  imbuement slots and categories, gold value, drop percent. Sections absent when the item has
  nothing to say — 330 of the 754 are coins, potions and materials with only a `value`, and a card
  of blank labels is what `boss-card.component.tsx:29-31` already rules out. Vocation shows the
  listed vocations, "Any vocation" when the item has a `slot` but no `vocs`, and nothing at all
  when it has no `slot`.
- **Front-end** — `formatChance` becomes `formatDropPercent`, printing the API's field. The web
  does not divide (non-negotiable 9).

### Technical References:
- `packages/web/src/features/boss/components/boss-card.component.tsx`
- `packages/web/src/features/boss/utils/boss-format.util.ts`
- `packages/web/src/features/boss/pages/bosses.page.tsx`
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts`
- `packages/api/src/entry-point/http/mapper/boss-catalog.mapper.ts`
- `packages/api/src/application/dao/boss-catalog.dao.ts`
- `packages/api/src/infrastructure/dao/boss-catalog.drizzle.dao.ts`
- `packages/api/src/config/database/schemas/item.schema.ts`
- `docs/roadmap/47-boss-filter-and-grid-polish.md`

## Blockers:
- The `chance / 1000` reading is inferred from the data, not from a rule the game states — no
  `docs/knowledge-base/wiki/` page documents loot chance and `data/server-config.json` carries no
  loot rate. The 344 rows at exactly `100000` are coins, so the reading is safe, but the DTO
  comment must say it is derived rather than stated, the way `EFFECTIVE_HP_HINT` does.
- Radix HoverCard is not keyboard-reachable. Acceptable only because the item name is plain text in
  the row — the hover card adds detail, it is never the only way to identify a drop.
- The fixed card height stays a hardcoded constant. Unlike `COLLAPSED_HEIGHT` a stale value now
  only means a taller or shorter scroll box, never a staggered grid.
