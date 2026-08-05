# 02 — Deals as a dropdown, "Level at most" removed

**Roadmap:** [47](../../roadmap/47-boss-filter-and-grid-polish.md) · **Scope:** front-end · **Depends on:** 01

## Context
- The cheap half of the filter bar rework. `deals` is already `BossElement[]`
  (`packages/web/src/features/boss/utils/boss-filter.util.ts:13`) and the control is already
  multi-select — a row of checkboxes at `boss-filters.component.tsx:96-105`. Only the control
  changes; the query model and `selectBosses` are untouched.
- "Level at most" is dead weight. The party's level is never read into it
  (`boss-filter.util.ts:23`) and nothing sets it but the input. It goes.
- Kept separate from task 03 because that one changes what the query *means*. This one cannot break
  a filter result.

## Technical details
- **Front-end** — replace the `<fieldset>` of checkboxes in `boss-filters.component.tsx:94-106`
  with the `MultiSelect` from task 01, labelled "Deals". `toggleDeals` at `:22-29` is no longer
  needed — the primitive hands back the whole next array.
- **Front-end** — delete the "Level at most" `<label>` and number input
  (`boss-filters.component.tsx:45-59`).
- **Front-end** — drop `maxLevel` from `BossQuery` (`boss-filter.util.ts:23-24`) and from the
  `selectBosses` predicate (`:59`). `EMPTY_QUERY` at `:27` never set it, so it needs no change.
- **Front-end** — keep the `ELEMENTS` constant and its comment (`boss-filters.component.tsx:5-10`):
  the filter still offers all seven elements, including ones no loaded boss deals.
- **Front-end** — the empty selection still means "no `deals` filter at all", exactly as
  `matchesDeals` already reads it (`boss-filter.util.ts:42-44`).

## Acceptance criteria
- [x] `(unit)` `selectBosses` no longer accepts or applies `maxLevel` — the type no longer carries
      it and a level cap cannot be expressed
- [x] `(integration)` opening the Deals dropdown and checking one element narrows the grid to bosses
      dealing it
- [x] `(integration)` checking a second element widens the grid back to bosses dealing either
- [x] `(integration)` unchecking every element restores the full list
- [x] `(integration)` the filter bar renders no "Level at most" control

## References
- `packages/web/src/features/boss/components/boss-filters.component.tsx` — the file being edited.
- `packages/web/src/features/boss/utils/boss-filter.util.ts:13,23-24,42-44,59` — `deals`,
  `maxLevel`, `matchesDeals`, the predicate.
- `packages/web/src/features/boss/utils/boss-filter.util.test.ts:96` — asserts `maxLevel: 50`
  combined with a sort. It goes with the field; keep the sort half of the case if it still says
  something.
- `packages/web/src/features/boss/pages/bosses.page.integration.test.tsx:223` (`getByLabelText`
  on a checkbox) and `:256-257`, the case pairing a sort with "Level at most". `:223` moves to the
  dropdown, `:257` goes with the field, and `:256` is left for task 03 to convert.
- `packages/web/src/features/planner/components/context-picker.component.test.tsx:9-16` — the
  open-then-assert pattern a portal-rendered list forces on every integration case below.
- `packages/web/src/shared/ui/multi-select.tsx` — from task 01.
- [docs/architecture-web.md](../../architecture-web.md) — the page owns the query, the component
  renders from props.
- Non-negotiable 9 — nothing here calculates; substring match and set membership only.

## Implement with
`/web-feature`
