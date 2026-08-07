# 53 — Captures table: paging, filters and a row action menu

**Depends on:** 34, 47 · **Status:** not-started · **Estimate:** 5

## Context
- The captures list renders every row at once (`captures.page.tsx:116`) and the table only grows —
  there is no paging, no search and no way to see hunt runs apart from boss runs.
- Five columns of furniture crowd the useful ones: `Started` duplicates what `Duration` implies,
  the party-level badge repeats the words "party lvl" on every row, and a flagged capture spends a
  cell on a timestamp. Both dropped facts survive on the report screen
  (`capture-report.page.tsx:66` and `:137`), so nothing is lost.
- Rename and Delete sit inline as always-visible buttons, so the widest column on the screen is the
  one used least often.
- `userscriptVersion` has been recorded since userscript 2.7 and is read straight back out of the
  database (`capture.mapper.ts:228`), but no screen shows it — the one thing that says which
  recorder generation a capture came from is invisible.
- Opening a capture is only reachable through the hunt name, which reads as "the hunt is a link"
  rather than "the row is the capture".

## Technical Details:
- **Back-end** — add `userscriptVersion` to the `listCaptures` select (`capture.drizzle.dao.ts:38`),
  to `CaptureListItemReadModel`, and to `CaptureResponseDto` as a nullable string; then
  `make codegen`. Nothing in the domain, the loader or the migrations changes.
- **Front-end** — `shared/ui/data-table.component.tsx` gains optional `pagination` (page index,
  page size, size options) and `onRowClick`. `capture-diff.page.tsx` passes neither and is
  untouched — one Tanstack wiring in the app stays true.
- **Front-end** — new `capture-filter.util.ts` mirroring `boss-filter.util.ts`: a `CaptureQuery`
  of `{ search, kinds }`, pure selection over the already-loaded list, unit-tested. Search matches
  the capture name and the hunt name case-insensitively; `kinds` is a `MultiSelect` over
  `hunt` / `boss_run` (`captureKind.ts`), empty meaning no filter.
- **Front-end** — query, page and page size live in the URL via `validateSearch` on `/captures`
  (`app.router.ts:46` is the precedent), so back-navigation from a capture detail returns to the
  same view. Page sizes 10 / 25 / 50, default 10.
- **Front-end** — new `shared/ui/alert-dialog.tsx` over `@radix-ui/react-alert-dialog` for the
  delete confirmation, which keeps naming the capture the way `capture-delete-button.component.tsx`
  does today. Focus trap, Escape-to-cancel and focus restored to the ⋯ trigger come from the
  primitive, not from hand-written handlers.
- **Front-end** — the Actions cell becomes a `MoreHorizontal` trigger over `DropdownMenu` (already
  a dependency) with `Pencil` Rename and `Trash2` Delete. Picking Rename puts focus in the Name
  cell's input; Save/Cancel stay as they are, with Enter saving and Escape cancelling.
- **Front-end** — the row navigates by holding a real `<Link>` in the Name cell, styled as plain
  text, with `onRowClick` as the mouse convenience. The ⋯ trigger, the rename input and its
  Save/Cancel stop propagation so they never navigate. The hunt name becomes plain text.
- **Front-end** — columns after the change: Name, Hunt, Duration, Party levels, State, Version,
  Actions. Party levels renders `267–314` (or `267`) with no prefix; state badges read
  `consistent`, `level up`, `build change`, `imbuement expiry`. A missing version renders `-`.
- **Dependencies** — `@radix-ui/react-alert-dialog` and `lucide-react` are new to
  `packages/web`. Both are first uses in the repo; icons are unicode glyphs today
  (`select.tsx:48`).

### Technical References:
- `packages/web/src/features/capture/pages/captures.page.tsx` — the page being rewritten.
- `packages/web/src/features/capture/components/capture-row.component.tsx` — columns, badges and
  the party-level cell.
- `packages/web/src/features/capture/components/capture-delete-button.component.tsx:23` — states
  the missing dialog primitive this item adds.
- `packages/web/src/features/capture/utils/capture-format.util.ts` — `formatPartyLevelRange` and
  `heterogeneityReasonLabel` carry the wording being shortened.
- `packages/web/src/shared/ui/data-table.component.tsx` — "no sorting, filtering or pagination
  until a screen asks"; this is the screen asking.
- `packages/web/src/features/boss/utils/boss-filter.util.ts` and
  `components/boss-filters.component.tsx` — the search + `MultiSelect` pattern to copy.
- `packages/web/src/shared/ui/multi-select.tsx` — already built on Radix `DropdownMenu`, so the
  action menu reuses a known primitive.
- `packages/api/src/infrastructure/dao/capture.drizzle.dao.ts:36` — the list query gaining
  `userscriptVersion`.
- `packages/api/src/infrastructure/repository/capture.mapper.ts:228` — proof the column is already
  persisted and read back.
- `tools/socket-capture/baiak-socket-capture.user.js:411` — where the version enters a capture, and
  why captures older than 2.7 have none.

## Blockers:
- Every capture loaded before userscript 2.7 has no `recorder-config` frame
  (`baiak-socket-capture.user.js:405`), so the Version column is empty for most of the existing
  rows. It only becomes useful going forward.
- `packages/web/.oxlintrc.json` forbids a `*.component.tsx` reaching the generated client, so the
  rename and delete mutations stay on the page and reach the menu and dialog as props — the same
  shape `captures.page.tsx:141` uses today.
- Making a `<tr>` clickable while it contains a menu trigger, a text input and two buttons is the
  one place this can regress: the integration test in `captures.page.integration.test.tsx` has to
  cover that renaming and opening the menu do **not** navigate.
