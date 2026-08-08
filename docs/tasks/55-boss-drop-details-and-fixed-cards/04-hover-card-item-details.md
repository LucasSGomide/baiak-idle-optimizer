# 04 — Hover card with item details on each drop

**Roadmap:** [55](../../roadmap/55-boss-drop-details-and-fixed-cards.md) · **Scope:** front-end · **Depends on:** 02, 03

## Context
- With 02 shipping the deduped `items[]` and 03 turning the drop table into a list, this slice is
  the payoff: hovering a drop shows what the item actually is.
- A stat block is not a tooltip. Radix HoverCard is the right primitive, and the Radix jsdom shims
  in `vitest.setup.ts:56-74` already cover the primitive family.
- 330 of the 754 items are coins, potions and materials with only a `value`. A card of blank labels
  is exactly what `boss-card.component.tsx:29-31` already rules out, so every section is absent when
  the item has nothing to say.

## Technical details
- **Dependencies** — add `@radix-ui/react-hover-card` and a `shared/ui/hover-card.tsx` over it.
- **Front-end** — new `item-details.component.tsx` inside `features/boss`, rendered in the hover
  card: sprite, name, slot, vocation, level, tier badge, stat block, flattened attributes,
  imbuement slots and categories, gold value, drop percent.
- **Front-end** — sections absent when the item has nothing to say; never a labelled blank.
- **Front-end** — vocation shows the listed vocations, "Any vocation" when the item has a `slot`
  but no `vocs`, and nothing at all when it has no `slot`.
- **Front-end** — the loot row looks the item up in the response's deduped `items[]` by `gameKey`;
  the row still renders normally if no item matches.
- **Front-end** — the hover card is not keyboard-reachable, and that is accepted: the item name is
  plain text in the row, so the hover card adds detail and is never the only way to identify a drop.

## Acceptance criteria
- [ ] `(unit)` hovering a drop row opens a hover card showing the item's name and sprite
- [ ] `(unit)` a weapon renders its stat block, attributes, imbuement slots and categories
- [ ] `(unit)` an equippable item renders its tier badge, level, slot and drop percent
- [ ] `(unit)` an item with only a `value` renders the value and drop percent and no empty stat,
      attribute or imbuement section
- [ ] `(unit)` an item with a `slot` and no `vocs` renders "Any vocation"; an item with no `slot`
      renders no vocation line at all
- [ ] `(unit)` a drop whose `gameKey` is absent from `items[]` still renders its row without
      throwing
- [ ] `(unit)` `shared/ui/hover-card.tsx` is the only module importing `@radix-ui/react-hover-card`

## References
- `packages/web/src/features/boss/components/boss-card.component.tsx`
- `packages/web/src/features/boss/utils/boss-format.util.ts`
- `packages/web/vitest.setup.ts` (Radix jsdom shims, lines 56-74)
- [docs/architecture-web.md](../../architecture-web.md), [docs/design.md](../../design.md),
  [docs/naming.md](../../naming.md)
- [docs/gotchas.md](../../gotchas.md) — cross-feature imports and the generated client

## Implement with
`/web-feature`
