# 47 — Boss filter controls and grid polish

**Depends on:** 37 · **Status:** done · **Estimate:** 3

## Context
- The bosses tab shipped with the filter bar 37 built and nothing has revisited it. Six defects,
  all front-end, all in `packages/web/src/features/boss`.
- The unreadable "Softest to" list is a bug the repo already fixed everywhere else.
  `shared/ui/select.tsx:6-18` exists precisely because native `<option>` renders white-on-white
  under the dark theme; `boss-filters.component.tsx:63` is the last native `<select>` in the app
  and simply never migrated.
- "Deals" is already multi-select — it is checkboxes (`boss-filters.component.tsx:99`), not radios.
  Only the control changes, not the filter.
- "Softest to" drives a **sort**, not a filter (`boss-filter.util.ts:62-75`). Making it multi-select
  means ordering by the *lowest* resistance among the picked elements — "I can deal fire or ice,
  show me who is softest to whatever I have". A min-reduce over fields the API already sent, so it
  stays inside non-negotiable 9.
- "Level at most" is dead weight: the party's level is never read into it (`boss-filter.util.ts:23`)
  and nothing sets it but the input itself.

## Technical Details:
- **Dependencies** — add `@radix-ui/react-dropdown-menu`. It ships `CheckboxItem`, so checked
  state, roving focus and the portal come for free; the Radix jsdom shims in `vitest.setup.ts:56-74`
  already cover it.
- **Front-end** — new `shared/ui/multi-select.tsx` over that primitive: a trigger summarising the
  selection, a checkbox list, an explicit clear. Used by both filters.
- **Front-end** — "Deals" and "Softest to" both become that multi-select;
  `boss-filters.component.tsx` loses its native `<select>` and its `<fieldset>`.
- **Front-end** — `BossQuery.sortElement?: BossElement` becomes `sortElements: BossElement[]`;
  empty keeps the API's level order. `selectBosses` sorts on `Math.min(...)` of the picked resists,
  level still the tiebreak (`boss-filter.util.ts:71-75`).
- **Front-end** — `BossCard`'s `highlightedElement` becomes `highlightedElements: BossElement[]`;
  the resist row at `boss-card.component.tsx:88-92` highlights every picked element.
- **Front-end** — drop `maxLevel` from `BossQuery`, from the `selectBosses` predicate
  (`boss-filter.util.ts:59`) and from the filter bar.
- **Front-end** — grid goes to three columns: `md:grid-cols-2 lg:grid-cols-3` at
  `bosses.page.tsx:61`.
- **Front-end** — every collapsed card is the same height. `h-full` on the `Card` plus a
  `min-h` on the collapsed body; the expanded card is free to grow. Empty sections stay absent —
  padding them with blank labels is what `boss-card.component.tsx:29-31` rules out.
- **Front-end** — the `isDescending` toggle keeps its labels but now reads as "most/least resistant
  across the picked elements" (`boss-filters.component.tsx:89`).

### Technical References:
- `packages/web/src/features/boss/components/boss-filters.component.tsx` — every control changes.
- `packages/web/src/features/boss/utils/boss-filter.util.ts` — `BossQuery`, `selectBosses`.
- `packages/web/src/features/boss/components/boss-card.component.tsx` — height, highlight.
- `packages/web/src/features/boss/pages/bosses.page.tsx:61` — the grid.
- `packages/web/src/shared/ui/select.tsx` — the themed-dropdown precedent and its token choices.
- `packages/web/src/features/planner/components/context-picker.component.tsx` — how a Radix
  dropdown is wired in this codebase.
- `packages/web/src/features/planner/components/context-picker.component.test.tsx:9-16` — the
  open-then-assert pattern a portal-rendered list forces on tests.

## As built
- **`h-full` was the wrong tool and is not in the result.** It equalises a card to its grid *row*,
  so a row holding one expanded card would drag its collapsed siblings up to 1527px — the exact
  staggering the rule forbids. What holds it is `items-start` on the grid plus `min-h-[50rem]` on
  the collapsed card only.
- The collapsed height was measured against the seeded 96, not estimated: 629px to 797px across the
  three-column range, stable from 960px to 1080px of grid width. 800px clears it. Verified after
  the fact — all 96 render at exactly 800, and expanding one takes it to 1527 while its neighbours
  stay put.
- **Radix `DropdownMenu` is modal by default**, which marks everything behind the open list
  `aria-hidden` and inert. For a filter that is a bug, not a default: the grid updates on every tick
  and the user has to see it. `modal={false}` is load-bearing, and its absence first showed up as
  two integration tests unable to find a single heading.
- `BossCard.highlightedElements` ended up optional with a default rather than required — nine sprite
  tests have no opinion on highlighting. The default has to be a hoisted constant;
  `react/no-object-type-as-default-prop` rejects an inline `[]`.
- The integration case pairing a sort with the level cap was deleted, not converted. Once the cap
  is gone the case asserts nothing the sort cases do not already cover.

## Blockers:
- The collapsed `min-h` is a hardcoded number with no natural source — the tallest collapsed card is
  whichever boss has summons *and* a full drop table, and only 3 of 96 summon anything
  (`boss-card.component.tsx:114`). Pick it from the rendered tallest and accept it needs revisiting
  if a section is added.
- Six integration tests drive the filters through the native control and break as a set:
  `bosses.page.integration.test.tsx:223` (`getByLabelText('holy')` checkbox), `:232`, `:242`, `:256`,
  `:266` (`selectOptions` on "Softest to") and `:257` ("Level at most"). They move to
  click-open-then-click-item.
- `boss-filter.util.test.ts:96` asserts `maxLevel: 50` combined with a sort; it goes with the field.
- The multi-select trigger has to say something useful when several elements are picked. "fire,
  ice, energy" overflows the bar at three columns — decide on a count-based summary before writing
  the component.
