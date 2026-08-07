# 02 — Data-table pagination and URL page state on `/captures`

**Roadmap:** [53](../../roadmap/53-captures-table-revamp.md) · **Scope:** front-end · **Depends on:** —

## Context
- The captures list renders every row at once (`captures.page.tsx:116`) and the table only grows.
- `shared/ui/data-table.component.tsx` says "no sorting, filtering or pagination until a screen
  asks" — this is the screen asking, so the primitive and its first consumer ship together and the
  shared change is never speculative.
- Page state lives in the URL so back-navigation from a capture detail returns to the same view.
  This slice establishes that URL contract; task 03 adds `search` and `kinds` to it.

## Technical details
- **Front-end** — `shared/ui/data-table.component.tsx` gains an optional `pagination` prop (page
  index, page size, size options) and an optional `onRowClick`. Both optional: `capture-diff.page.tsx`
  passes neither and is untouched — one Tanstack wiring in the app stays true.
- **Front-end** — page and page size live in the URL via `validateSearch` on `/captures`
  (`app.router.ts:46` is the precedent). Page sizes 10 / 25 / 50, default 10.
- **Front-end** — changing page size resets to the first page; a page index past the end of the
  list clamps rather than rendering an empty table.
- **Front-end** — paging is pure selection over the already-loaded list. No API change, no new
  query parameter reaching the back-end.
- **Front-end** — the front-end is dumb (non-negotiable 9): slicing an array is a trivial reduce
  and belongs here; nothing rule-shaped is introduced.

## Acceptance criteria
- [ ] `(unit)` `DataTable` with `pagination` renders only the rows of the current page
- [ ] `(unit)` `DataTable` without `pagination` renders every row and no pager controls
- [ ] `(unit)` the page-size selector offers 10 / 25 / 50
- [ ] `(unit)` `DataTable` with `onRowClick` invokes it with the clicked row, and renders without
      error when the prop is omitted
- [ ] `(unit)` changing page size resets the page index to the first page
- [ ] `(unit)` a page index past the end of the list clamps to the last page instead of rendering
      an empty body
- [ ] `(integration)` `/captures` reads page and page size from the URL search params and defaults
      to page 1, size 10
- [ ] `(integration)` moving to page 2 on `/captures` writes the page into the URL

## References
- `packages/web/src/shared/ui/data-table.component.tsx` — "no sorting, filtering or pagination
  until a screen asks".
- `packages/web/src/features/capture/pages/captures.page.tsx` — the page being rewritten.
- `packages/web/src/app/app.router.ts:46` — the `validateSearch` precedent.
- `packages/web/src/features/capture/pages/capture-diff.page.tsx` — the other `DataTable` consumer,
  which must stay untouched.
- [docs/architecture-web.md](../../architecture-web.md), [docs/design.md](../../design.md),
  [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
