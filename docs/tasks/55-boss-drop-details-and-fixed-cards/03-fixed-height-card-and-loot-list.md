# 03 — Fixed-height boss card with a scrolling loot list

**Roadmap:** [55](../../roadmap/55-boss-drop-details-and-fixed-cards.md) · **Scope:** front-end · **Depends on:** 01

## Context
- 47 fixed the collapsed card at `min-h-[50rem]` and let the expanded one grow
  (`boss-card.component.tsx:34`). Expanding still staggers the grid, and the height is a hardcoded
  measurement whose own comment admits it goes stale.
- One fixed card height with the loot scrolling inside removes both problems: no expand state, no
  stagger, and a stale constant now only means a taller or shorter scroll box.
- The drop percent from 01 lands here; the web prints the API's field and does not divide
  (non-negotiable 9).

## Technical details
- **Front-end** — `BossCard` loses `isExpanded`, the `Show all N drops` button and
  `RAREST_DROP_COUNT`. All drops render, always.
- **Front-end** — `COLLAPSED_HEIGHT` becomes one fixed card height (`42rem`, tuned on screen — 34rem left the loot box only two rows tall); the
  loot section is the only `overflow-y-auto` region and fills the space left over.
- **Front-end** — header, stats, resists, deals and summons stay pinned, so a card that summons
  just gets a shorter loot box.
- **Front-end** — the drop table becomes a `<ul>` of sprite + item name, still rarest-first as the
  API ordered it. The `Table` components come out of the card.
- **Front-end** — `formatChance` becomes `formatDropPercent`, printing the API's `dropPercent`
  field. `maxAmount` stops being rendered — a deliberate call, not a gap.
- **Front-end** — the fixed height stays a hardcoded constant; note in the comment that a stale
  value now only mis-sizes the scroll box.

## Acceptance criteria
- [x] `(unit)` `formatDropPercent` formats `100` and `0.25` from the API field, doing no division
- [x] `(unit)` `BossCard` renders every drop, with no `Show all N drops` control present
- [x] `(unit)` drops render as list items in the API's order, rarest first
- [x] `(unit)` `BossCard` renders no `Table` element and no `maxAmount` value
- [x] `(unit)` two cards with very different drop counts render at the same fixed height
- [x] `(manual)` a card with summons shows a shorter loot box while header, stats, resists and
      deals stay pinned, and the grid does not stagger

## References
- `packages/web/src/features/boss/components/boss-card.component.tsx`
- `packages/web/src/features/boss/utils/boss-format.util.ts`
- `packages/web/src/features/boss/pages/bosses.page.tsx`
- [docs/roadmap/47-boss-filter-and-grid-polish.md](../../roadmap/47-boss-filter-and-grid-polish.md)
- [docs/architecture-web.md](../../architecture-web.md), [docs/design.md](../../design.md),
  [docs/naming.md](../../naming.md)

## Implement with
`/web-feature`
