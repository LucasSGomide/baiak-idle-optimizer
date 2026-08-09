# 56 — Boss filter drawer, drop-level filtering and paging

**Depends on:** 37, 47, 55 · **Status:** done · **Estimate:** 6

## Context
- Three controls sit in a row above the grid (`boss-filters.component.tsx:27`) and there is no room
  for more. Class, item type and level range are the filters actually wanted, and none of them fits.
- Every filter today selects **bosses**. The one that matters selects **drops**: a druid wants the
  card to show the rods, not 65 rows of knight gear he cannot equip.
- All 96 cards render at once (`bosses.page.tsx:69`) at `h-[42rem]` each. `/captures` already pages
  (roadmap 53); the boss grid is the heavier screen and does not.
- Filter state is component state, so a refresh loses it and "level 200–300 druid rods" is not a
  link. `/captures` solved this with `validateSearch` (`app.router.ts:38`).
- Decided during the grilling, overriding the original ask: the drawer **overlays** and starts
  **closed**, and its filters are staged behind **Apply** rather than live. The search box stays on
  the page and stays instant.
- Out of scope: `deals` and `sortElements` (`boss-filters.component.tsx:39,57`) stay exactly where
  and how they are today, outside the drawer. A follow-up roadmap item covers moving and reworking
  the resist sort; this item only adds the four new controls and paging.

## Technical Details:
- **Back-end** — new `ItemType` enum (`enumName: 'ItemType'`, non-negotiable 3): `sword`, `axe`,
  `club`, `distance`, `fist`, `wand`, `rod`, `shield`, `helmet`, `armor`, `legs`, `boots`, `amulet`,
  `ring`, `ammo`, `sellable`. Exposed-only; no Postgres enum, no migration.
- **Back-end** — `BossLootItemResponseDto` gains `itemTypes: ItemType[]`, an **array**: `wt=wand`
  with `vocs={sorcerer,druid}` is both a wand and a rod, and 3 boss-loot items are exactly that.
  Everything else resolves to one. The classification is API-side because it is a rule, which is
  what `boss-filter.util.ts:5` says the front-end may not hold (non-negotiable 9).
- **Back-end** — the rules: `wt=wand` splits on `vocs` (sorcerer → `wand`, druid → `rod`, both →
  both); the other five `wt` values map straight through; `slot` with no `wt` maps to its slot name;
  `slot is null` → `sellable`. Lives beside `BossLootItemReadModel`, not in the DAO's SQL.
- **Back-end** — `make codegen` after the DTO change; both `openapi.json` and
  `packages/web/src/api/generated` are committed and `make codegen-check` fails if they are stale.
- **Front-end** — `shared/ui/sheet.tsx` over `@radix-ui/react-dialog`: left-anchored overlay drawer,
  focus trap and Escape from the primitive. Trigger is a `SlidersHorizontal` button above the grid
  carrying a numeric badge: the total count of selected values across the drawer's four controls
  (e.g. 3 classes + 2 types = `5`), not a count of which controls have a selection — a badge stuck
  at the group count would read the same for one class picked and three.
- **Front-end** — `BossQuery` grows `classes: Vocation[]`, `itemTypes: ItemType[]`,
  `minLevel: number | null`, `maxLevel: number | null`. `deals`, `sortElements` and `isDescending`
  stay on the page exactly as they render today (`boss-filters.component.tsx:39,57`) — out of scope,
  see Context. `search` also stays on the page.
- **Front-end** — drop selection runs first: a loot row survives if its item matches **both** the
  class and the type selection (empty = no filter). A class only ever matches equipment — `vocs`
  null is "any class" for gear but a `crystal coin` has no class, so `sellable` never matches a
  class filter. Then a boss with zero surviving drops is dropped from the grid, and `search`
  matches only the drops that survived. `boss-card.component.tsx:179` renders `Drops (4 of 65)`
  while narrowed.
- **Front-end** — level range filters `boss.minLevel`, inclusive both ends. Bounds are a min/max
  over the loaded bosses (5–340 today) shown as placeholders; out-of-range input clamps and
  `min > max` swaps. Either side empty is unbounded.
- **Front-end** — client-side paging over `selectBosses`'s **output**, sizes 12 / 24 / 48 (multiples
  of the 3-column grid), default 12. Order matters: `selectBosses` already filters and — when
  `sortElements` is set — sorts by softest resistance (`boss-filter.util.ts:81`); paging slices
  after that, never before it, or a resist sort would only ever be applied within one page. Apply,
  Clear and a search keystroke all return to page 1.
- **Front-end** — new `bosses-search.util.ts` mirroring `captures-search.util.ts`, wired through
  `validateSearch` on `/bosses`. The URL holds the **applied** query only; the drawer edits a draft
  and Apply commits it. Clear wipes the drawer's five groups and commits at once — it never leaves
  a button labelled Clear having cleared nothing.
- **Dependencies** — `@radix-ui/react-dialog` is new to `packages/web`;
  `@radix-ui/react-alert-dialog` is present but is a separate package.

### Technical References:
- `packages/web/src/features/boss/utils/boss-filter.util.ts` — `selectBosses` and the doc comment
  that draws the non-negotiable 9 line this item respects.
- `packages/web/src/features/boss/components/boss-filters.component.tsx` — the row being replaced.
- `packages/web/src/features/boss/pages/bosses.page.tsx:45` — `BossGrid`, which owns the query.
- `packages/web/src/features/boss/components/boss-card.component.tsx:177` — the drop list and its
  `Drops (n)` heading.
- `packages/web/src/features/capture/utils/captures-search.util.ts` — the parse/serialise precedent.
- `packages/web/src/app/app.router.ts:38` — `validateSearch` wiring on `/captures`.
- `packages/web/src/shared/ui/data-table.component.tsx:159` — the paging control's markup and
  `aria-label="Pagination"`.
- `packages/api/src/entry-point/http/dto/boss-catalog-response.dto.ts:169` —
  `BossLootItemResponseDto`, and the `vocs` comment stating that null means any vocation.
- `packages/api/src/entry-point/http/decorator/api-enums.decorator.ts` — where `ApiItemTypeProperty`
  joins the existing enum decorators.
- `packages/api/src/domain/value-object/equip-slot.enum.ts` and `vocation.enum.ts` — the two enums
  the classification reads.

## As built
- **The classification needed a fallback the plan did not name.** `slot` covers eight of the
  sixteen types; `weapon` says nothing `wt` does not already say, and `trinket` names no type at
  all. Both fall through to `sellable`, as does an unknown `wt` whose slot is also unmapped, because
  an empty array is a drop no filter can reach. Same reasoning gives a `wt=wand` restricted to
  neither caster **both** `wand` and `rod`.
- **`selectBosses` changed shape.** It returns `{ boss, drops, totalDrops }` rather than `Boss[]` —
  the card needs the surviving rows *and* the size of the list they came from to head itself
  `Drops (1 of 2)`, and the search has to run over the survivors, so both had to come out of one
  pass.
- **Tanstack Router encodes a list as JSON, not as a repeated param.** `?deals=["holy"]` is what it
  writes; the parser takes that, a bare `?deals=holy` and an array alike, so a hand-written link
  still works. The URL assertions are on the parsed search object, never on the encoded string.
- **A modal drawer hides the page from the accessibility tree.** While it is open, `getAllByRole`
  sees the drawer and nothing else — which is the point, and why the tests that assert the grid did
  *not* change read the card count off the DOM instead.
- **The pager had to be extracted before it could be reused.** `DataTablePager` was private to
  `data-table.component.tsx`; it is now `shared/ui/pager.component.tsx`, taking an `itemLabel`
  ("Rows" / "Cards") and a `useId` for its size select so two pagers on one screen cannot collide.
- **The page's tests moved tier.** Reading filters off the route means `BossesPage` cannot render
  bare, so every existing case now goes through `renderRouteTree` and a `boss-route.mock.ts`,
  mirroring what the capture feature already does.

## Blockers:
- **The 1024px shell is why the drawer overlays.** `root-layout.component.tsx:29` caps every route
  at `max-w-5xl`; a docked 16rem sidebar leaves ~700px, which cannot hold three `h-[42rem]` cards.
  If the grid ever needs to be wider, that is a shell change, not a boss-page change.
- **Rod is inferred, not stated.** The catalog has no `rod` weapon type — `falcon rod` and
  `snakebite rod` are both `wt=wand, vocs={druid}`. The split is this repo's rule, and a game deploy
  that gives a druid a genuine wand would misfile it.
- **`sellable` is a negative definition** — `slot is null`, which today is 330 of the 754 boss-loot
  keys and lumps `crystal coin` with `dream warden mask`. A future non-equipment item with a slot
  would silently leave the bucket.
- **`ammo` has exactly one item** in the whole boss-loot set. It ships as an option that returns one
  drop, on purpose: the alternative is an equip slot the filter cannot reach.
