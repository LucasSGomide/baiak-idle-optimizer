# 05 — Client-side paging over the boss grid

**Roadmap:** [56](../../roadmap/56-boss-filter-drawer-and-paging.md) · **Scope:** front-end · **Depends on:** 02

## Context
- All 96 cards render at once (`bosses.page.tsx:69`) at `h-[42rem]` each. `/captures` already pages
  (roadmap 53); the boss grid is the heavier screen and does not.
- Orthogonal to the drawer — it needs the URL state from 02 and nothing from 03 or 04, so it can
  land in either order relative to them.

## Technical details
- **Front-end** — client-side paging over `selectBosses`'s **output**, sizes 12 / 24 / 48 (multiples
  of the 3-column grid), default 12.
- **Front-end** — order matters: `selectBosses` already filters and — when `sortElements` is set —
  sorts by softest resistance (`boss-filter.util.ts:81`); paging slices after that, never before it,
  or a resist sort would only ever be applied within one page.
- **Front-end** — Apply, Clear and a search keystroke all return to page 1. Same reasoning as
  `withCaptureQuery`: the card on screen may not survive the filter, so holding the index lands on a
  page that no longer exists.
- **Front-end** — `page` and `pageSize` join `bosses-search.util.ts` on the precedent's terms:
  one-based `page` because it is user-facing, an unknown `pageSize` is not honoured, and both
  defaults are omitted from the URL.
- **Front-end** — reuse the paging control's markup and `aria-label="Pagination"` from
  `data-table.component.tsx:159` rather than inventing a second pager.

## Acceptance criteria
- [x] `(unit)` paging slices `selectBosses`'s output, so a resist sort orders the whole filtered set
      before the first page is cut
- [x] `(unit)` an unknown `pageSize` in the URL falls back to 12, and both defaults are omitted when
      the search is written back
- [x] `(integration)` the grid renders 12 cards by default with a `Pagination` control, and page 2
      shows the next 12
- [x] `(integration)` changing the page size to 24 or 48 returns to page 1 and renders that many
      cards
- [x] `(integration)` any change to the applied query returns to page 1 — a search keystroke, and
      whichever filter controls the page carries at the time (Apply and Clear once 03 lands)
- [x] `(integration)` `/bosses?page=2` renders the second page on first paint, and paging back to 1
      leaves the address bar as it started

## References
- `packages/web/src/shared/ui/data-table.component.tsx:159` — the paging control's markup and
  `aria-label="Pagination"`.
- `packages/web/src/features/capture/utils/captures-search.util.ts` — `parsePageSize`,
  `withCapturePage` and the return-to-page-1 rule this mirrors.
- `packages/web/src/features/boss/utils/boss-filter.util.ts:81` — the resist sort that must run
  before the slice.
- `packages/web/src/features/boss/pages/bosses.page.tsx:69` — the grid rendering all 96 cards today.
- [docs/design.md](../../design.md), [docs/architecture-web.md](../../architecture-web.md).

## Implement with
`/web-feature`
