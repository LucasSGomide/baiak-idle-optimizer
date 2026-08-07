# 03 — Capture search and kind filter

**Roadmap:** [53](../../roadmap/53-captures-table-revamp.md) · **Scope:** front-end · **Depends on:** 02

## Context
- The captures list has no search and no way to see hunt runs apart from boss runs; the table only
  grows, so paging alone does not make a capture findable.
- The boss screen already solved the same problem — `boss-filter.util.ts` plus a search box and a
  `MultiSelect` — so this slice copies that pattern rather than inventing one.
- Filter state joins the page state task 02 put in the URL, so back-navigation from a capture
  detail returns to the same filtered view.

## Technical details
- **Front-end** — new `capture-filter.util.ts` mirroring `boss-filter.util.ts`: a `CaptureQuery` of
  `{ search, kinds }`, pure selection over the already-loaded list, unit-tested.
- **Front-end** — search matches the capture name and the hunt name case-insensitively; `kinds` is
  a `MultiSelect` over `hunt` / `boss_run` (`captureKind.ts`), empty meaning no filter.
- **Front-end** — `search` and `kinds` join page and page size in the URL via `validateSearch` on
  `/captures`.
- **Front-end** — changing a filter resets to the first page, so a filtered list never opens on an
  out-of-range page.
- **Front-end** — `shared/ui/multi-select.tsx` is already built on Radix `DropdownMenu`; reuse it,
  do not add a primitive.
- **Front-end** — the filter util is pure and holds no React state; the page owns the query and
  passes it down (non-negotiable 9).

## Acceptance criteria
- [ ] `(unit)` `capture-filter.util` matches the capture name case-insensitively
- [ ] `(unit)` `capture-filter.util` matches the hunt name case-insensitively
- [ ] `(unit)` an empty `kinds` selection returns every capture, and selecting `boss_run` returns
      only boss runs
- [ ] `(unit)` `search` and `kinds` combine — a capture must satisfy both to survive
- [ ] `(integration)` typing in the search box on `/captures` writes `search` into the URL and
      narrows the rendered rows
- [ ] `(integration)` changing a filter resets the page index to the first page

## References
- `packages/web/src/features/boss/utils/boss-filter.util.ts` and
  `components/boss-filters.component.tsx` — the search + `MultiSelect` pattern to copy.
- `packages/web/src/shared/ui/multi-select.tsx` — already built on Radix `DropdownMenu`.
- `packages/web/src/features/capture/pages/captures.page.tsx` — the page being rewritten.
- `captureKind.ts` — the `hunt` / `boss_run` enum the `MultiSelect` offers.
- [docs/architecture-web.md](../../architecture-web.md), [docs/design.md](../../design.md),
  [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
