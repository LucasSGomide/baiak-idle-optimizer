# 04 — Class and item-type filtering, at the drop level

**Roadmap:** [56](../../roadmap/56-boss-filter-drawer-and-paging.md) · **Scope:** front-end · **Depends on:** 01, 03

## Context
- Every filter today selects **bosses**. The one that matters selects **drops**: a druid wants the
  card to show the rods, not 65 rows of knight gear he cannot equip.
- Class and item type are one mechanic, not two — both narrow the loot rows first, and the boss
  survives only if a row does. Splitting them would split the same pass in half.
- The classification arrives from the API as `itemTypes` (task 01), so nothing here decides what an
  item *is* — non-negotiable 9 stays intact.

## Technical details
- **Front-end** — `BossQuery` grows `classes: Vocation[]` and `itemTypes: ItemType[]`, both
  serialised into `bosses-search.util.ts` on the existing terms and both edited in the drawer behind
  Apply.
- **Front-end** — drop selection runs first: a loot row survives if its item matches **both** the
  class and the type selection (empty = no filter). A class only ever matches equipment — `vocs`
  null is "any class" for gear but a `crystal coin` has no class, so `sellable` never matches a
  class filter. Then a boss with zero surviving drops is dropped from the grid, and `search`
  matches only the drops that survived.
- **Front-end** — `boss-card.component.tsx:179` renders `Drops (4 of 65)` while narrowed, and the
  plain `Drops (65)` when not.
- **Front-end** — the two new groups feed the trigger badge's total-count-of-values sum from 03.
- **Front-end** — this is set membership over data the API already classified, not calculation
  (non-negotiable 9, and the doc comment at `boss-filter.util.ts:5`).

## Acceptance criteria
- [x] `(unit)` a loot row survives only when it matches **both** the class and the type selection,
      and an empty group filters nothing
- [x] `(unit)` an item with null `vocs` matches every class filter, but a `sellable` item matches
      none
- [x] `(unit)` a boss whose every drop is filtered out is dropped from the grid
- [x] `(unit)` `search` runs over the surviving drops only, not the full loot list, once a
      class or type filter is active
- [x] `(integration)` picking a class and a type in the drawer and pressing Apply narrows both the
      grid and each card's drop list
- [x] `(integration)` a narrowed card's heading reads `Drops (4 of 65)`, and reads `Drops (65)` with
      no drop filter active
- [x] `(integration)` the trigger badge counts each selected class and type individually — 3 classes
      plus 2 types reads `5`

## References
- `packages/web/src/features/boss/utils/boss-filter.util.ts` — `selectBosses`, `matchesSearch` over
  the full loot list, and the doc comment drawing the non-negotiable 9 line.
- `packages/web/src/features/boss/components/boss-card.component.tsx:177` — the drop list and its
  `Drops (n)` heading.
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts:169` —
  `BossLootItemResponseDto`, `itemTypes` and the `vocs` comment stating that null means any
  vocation.
- `packages/web/src/api/generated` — where `ItemType` arrives from; never imported outside the
  feature's own types.
- [docs/design.md](../../design.md), [docs/architecture-web.md](../../architecture-web.md).

## Implement with
`/web-feature`
