# 03 — Filter drawer, Apply/Clear, and the level range

**Roadmap:** [56](../../roadmap/56-boss-filter-drawer-and-paging.md) · **Scope:** front-end · **Depends on:** 02

## Context
- Three controls sit in a row above the grid (`boss-filters.component.tsx:27`) and there is no room
  for more. Class, item type and level range are the filters actually wanted, and none of them fits.
- This slice builds the container and proves it with one real control — the level range — so the
  drawer ships with something in it rather than as an empty shell. Class and item type land in 04.
- Decided during the grilling, overriding the original ask: the drawer **overlays** and starts
  **closed**, and its filters are staged behind **Apply** rather than live. The search box stays on
  the page and stays instant.

## Technical details
- **Front-end** — `shared/ui/sheet.tsx` over `@radix-ui/react-dialog`: left-anchored overlay drawer,
  focus trap and Escape from the primitive.
- **Front-end** — trigger is a `SlidersHorizontal` button above the grid carrying a numeric badge:
  the total count of selected values across the drawer's four controls (e.g. 3 classes + 2 types =
  `5`), not a count of which controls have a selection — a badge stuck at the group count would read
  the same for one class picked and three. With the level range only, min and max each count as one.
- **Front-end** — the drawer edits a **draft**; the URL holds the **applied** query only, and Apply
  commits it. Clear wipes the drawer's groups and commits at once — it never leaves a button
  labelled Clear having cleared nothing.
- **Front-end** — `BossQuery` grows `minLevel: number | null` and `maxLevel: number | null`.
  Level range filters `boss.minLevel`, inclusive both ends. Bounds are a min/max over the loaded
  bosses (5–340 today) shown as placeholders; out-of-range input clamps and `min > max` swaps.
  Either side empty is unbounded.
- **Front-end** — the level bounds join `bosses-search.util.ts` on the same terms as the rest:
  optional, defaults omitted, junk dropped.
- **Dependencies** — `@radix-ui/react-dialog` is new to `packages/web`;
  `@radix-ui/react-alert-dialog` is present but is a separate package.
- **Front-end** — the 1024px shell is why the drawer overlays: `root-layout.component.tsx:29` caps
  every route at `max-w-5xl`, and a docked 16rem sidebar leaves ~700px, which cannot hold three
  `h-[42rem]` cards.

## Acceptance criteria
- [ ] `(integration)` the drawer starts closed, opens from the `SlidersHorizontal` trigger, and
      closes on Escape and on the overlay
- [ ] `(integration)` editing the level range inside the drawer changes neither the grid nor the URL
      until Apply is pressed
- [ ] `(integration)` Apply commits the draft to the URL and narrows the grid to bosses whose
      `minLevel` is inside the range, inclusive at both ends
- [ ] `(unit)` `min > max` swaps the two, out-of-range input clamps to the loaded bounds, and an
      empty side is unbounded
- [ ] `(unit)` the trigger badge is the total count of selected values across the drawer's groups,
      not the number of groups with a selection
- [ ] `(integration)` Clear empties the drawer's groups and commits in the same action, leaving the
      grid unfiltered and the badge gone
- [ ] `(integration)` the on-page search box still filters instantly, without Apply

## References
- `packages/web/src/features/boss/components/boss-filters.component.tsx` — the row being replaced.
- `packages/web/src/features/boss/pages/bosses.page.tsx:45` — `BossGrid`, which owns the query.
- `packages/web/src/features/boss/utils/boss-filter.util.ts` — `BossQuery`, `EMPTY_QUERY` and
  `selectBosses`.
- `packages/web/src/app/root-layout.component.tsx:29` — the `max-w-5xl` cap behind the overlay
  decision.
- [docs/design.md](../../design.md) — anything rendering UI.
- [docs/architecture-web.md](../../architecture-web.md), [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
