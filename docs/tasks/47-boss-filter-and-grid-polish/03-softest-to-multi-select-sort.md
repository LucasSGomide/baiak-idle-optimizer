# 03 — "Softest to" as a multi-select sort

**Roadmap:** [47](../../roadmap/47-boss-filter-and-grid-polish.md) · **Scope:** front-end · **Depends on:** 02

## Context
- The last native `<select>` in the app lives at `boss-filters.component.tsx:63`. Its `<option>`
  children render white-on-white under the dark theme — the exact bug
  `packages/web/src/shared/ui/select.tsx:6-18` was written to kill everywhere else. This filter
  never migrated.
- "Softest to" is a **sort**, not a filter (`boss-filter.util.ts:62-75`), so allowing several
  elements needs an ordering rule. **Decided:** order by the *lowest* resistance among the picked
  elements — "I can deal fire or ice, show me who is softest to whatever I have".
- A `Math.min` over values the API already sent is a trivial reduce, so this stays on the front end
  under non-negotiable 9. A summed or weighted score would not; do not turn it into one.
- Depends on 02 only because both rewrite `boss-filters.component.tsx`. Running them in series
  avoids a conflict; there is no behavioural dependency.

## Technical details
- **Front-end** — `BossQuery.sortElement?: BossElement | undefined` becomes
  `sortElements: BossElement[]` (`boss-filter.util.ts:20`). An empty array keeps the API's own
  `min_level asc, name asc` order, exactly as `undefined` did at `:64`. `EMPTY_QUERY` at `:27`
  gains `sortElements: []`.
- **Front-end** — dropping the optional field means the `exactOptionalPropertyTypes` note at
  `boss-filter.util.ts:15-19` no longer applies to it. Remove the stale comment rather than leaving
  it to mislead.
- **Front-end** — `selectBosses` sorts on `Math.min(...picked.map(resistAgainst))`, `minLevel` still
  the tiebreak and still always ascending (`boss-filter.util.ts:71-75`). Keep `resistAgainst`'s
  `?? 0` fallback at `:47` — a boss with no entry for an element is neutral, not soft.
- **Front-end** — replace the native `<select>` (`boss-filters.component.tsx:61-81`) with the
  `MultiSelect` from task 01, labelled "Softest to". The "Level order" option disappears: an empty
  selection is what clears the sort now.
- **Front-end** — the `isDescending` toggle (`boss-filters.component.tsx:83-91`) still renders only
  while something is picked, and keeps its "Least/Most resistant first" labels — they read correctly
  against a set.
- **Front-end** — `BossCard`'s `highlightedElement?: BossElement` becomes
  `highlightedElements: BossElement[]` (`boss-card.component.tsx:22-23`); the resist row at
  `:88-92` highlights every picked element, not one. `bosses.page.tsx:64` passes the array.

## Acceptance criteria
- [ ] `(unit)` with one element picked, `selectBosses` orders least-resistant-to-it first —
      unchanged from today's single-element behaviour
- [ ] `(unit)` with two elements picked, a boss is ranked by its lower resistance of the two
- [ ] `(unit)` `minLevel` breaks ties ascending even when `isDescending` is set
- [ ] `(unit)` an empty `sortElements` preserves the input order untouched
- [ ] `(integration)` picking an element from the "Softest to" dropdown reorders the grid
- [ ] `(integration)` picking a second element reorders again by the lower of the two resists
- [ ] `(integration)` clearing the selection restores level order and hides the direction toggle
- [ ] `(integration)` every picked element is highlighted in a card's resist row

## References
- `packages/web/src/features/boss/utils/boss-filter.util.ts:15-24,46-48,62-75` — the query field,
  `resistAgainst`, the sort.
- `packages/web/src/features/boss/components/boss-filters.component.tsx:61-91` — the native select
  and the direction toggle.
- `packages/web/src/features/boss/components/boss-card.component.tsx:22-23,88-92` — the highlight.
- `packages/web/src/features/boss/pages/bosses.page.tsx:64` — where the prop is passed.
- `packages/web/src/features/boss/pages/bosses.page.integration.test.tsx:232,242,247,256,266` —
  every remaining case driving `selectOptions` on the native control, plus the direction toggle at
  `:247`. They move to click-open-then-click-item. `:256` is the residue of the sort-plus-level-cap
  case task 02 stripped the cap from.
- `packages/web/src/shared/ui/select.tsx:6-18` — why the native control had to go.
- Non-negotiable 9 — a min-reduce is allowed; a score is not.

## Implement with
`/web-feature`
