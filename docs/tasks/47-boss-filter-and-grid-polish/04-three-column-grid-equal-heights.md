# 04 — Three-column grid, equal collapsed card heights

**Roadmap:** [47](../../roadmap/47-boss-filter-and-grid-polish.md) · **Scope:** front-end · **Depends on:** —

## Context
- The grid caps at two columns (`bosses.page.tsx:61`) and wastes a wide viewport across 96 cards.
- Collapsed cards have visibly different heights because three sections are conditional: Deals
  (`boss-card.component.tsx:101`), Summons (`:114`) and the drop table (`:131`). Only 3 of the 96
  bosses summon anything, so a card with summons stands a row taller than its neighbours.
- **Decided:** every *collapsed* card is the same height, not merely every card in a row. Expanding
  the drop table is still free to grow the card.
- Equalising must not mean rendering placeholder rows. `boss-card.component.tsx:29-31` argues
  explicitly that a card full of blank labels reads as broken data, and that stands.
- Independent of tasks 01–03: this touches the page's grid classes and the card wrapper, not the
  filter bar or the query.

## Technical details
- **Front-end** — `bosses.page.tsx:61` goes to `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`. The
  one-column base stays; three columns on a phone is unreadable.
- **Front-end** — `h-full` on the `Card` so it fills its stretched grid cell. The `<li>` already
  stretches by CSS Grid default; the card currently does not fill it.
- **Front-end** — a `min-h` on the collapsed card body, dropped while `isExpanded`
  (`boss-card.component.tsx:34,55`). Pick the value from the tallest collapsed card as rendered —
  a boss with summons and a full rarest-drops table.
- **Front-end** — the `min-w-0` on `Card` (`shared/ui/card.tsx:22-25`) is load-bearing at three
  columns: the drop table is what would otherwise push the page past the viewport. Do not remove it,
  and check the table still scrolls inside its own container at the narrower cell width.
- **Front-end** — the hardcoded height is a maintenance cost taken knowingly. Comment it with what
  it was measured against, so the next person adding a card section knows it needs revisiting.

## Acceptance criteria
- [ ] `(unit)` a collapsed card with no summons and a collapsed card with summons render the same
      minimum-height class — the equalising is a property of the card, not of the data
- [ ] `(unit)` expanding the drop table removes the minimum-height constraint
- [ ] `(unit)` a boss with no summons still renders no Summons heading, and one with no dealt
      elements no Deals heading — sections stay absent, never blank
- [ ] `(integration)` the grid renders three columns at the large breakpoint and one at the base
- [ ] `(unit)` the card keeps `min-w-0` and the drop table still renders inside its own scroll
      container — the two classes that keep a wide table from widening the page
- [ ] `(manual)` at the three-column breakpoint in a real browser, the page body does not scroll
      horizontally on the boss with the longest drop table

## References
- `packages/web/src/features/boss/pages/bosses.page.tsx:61` — the grid classes.
- `packages/web/src/features/boss/components/boss-card.component.tsx:29-31,34,55,101,114,131` —
  the no-blank-sections rule, the expand state, the conditional sections.
- `packages/web/src/shared/ui/card.tsx:22-25` — why `min-w-0` is there.
- `packages/web/src/shared/ui/ui-primitives.test.tsx:16-34` — the existing case asserting `Table`
  renders inside a scroll container; the unit criterion below is the card-level counterpart.
- `packages/web/src/features/boss/components/boss-card.component.test.tsx` — where the card's unit
  criteria belong.
- [docs/architecture-web.md](../../architecture-web.md) — styling conventions.

## Implement with
`/web-feature`
