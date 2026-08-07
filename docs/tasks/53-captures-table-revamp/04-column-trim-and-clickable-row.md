# 04 — Column trim, Version cell and a clickable row

**Roadmap:** [53](../../roadmap/53-captures-table-revamp.md) · **Scope:** front-end · **Depends on:** 01, 02

## Context
- Five columns of furniture crowd the useful ones: `Started` duplicates what `Duration` implies,
  the party-level badge repeats the words "party lvl" on every row, and a flagged capture spends a
  cell on a timestamp. Both dropped facts survive on the report screen
  (`capture-report.page.tsx:66` and `:137`), so nothing is lost.
- Task 01 put `userscriptVersion` on the list payload; this slice is where it becomes visible.
- Opening a capture is only reachable through the hunt name, which reads as "the hunt is a link"
  rather than "the row is the capture".

## Technical details
- **Front-end** — columns after the change: Name, Hunt, Duration, Party levels, State, Version,
  Actions. `Started` and the flagged timestamp cell are dropped.
- **Front-end** — Party levels renders `267–314` (or `267`) with no prefix; state badges read
  `consistent`, `level up`, `build change`, `imbuement expiry`. The wording being shortened lives in
  `capture-format.util.ts` (`formatPartyLevelRange`, `heterogeneityReasonLabel`).
- **Front-end** — a missing `userscriptVersion` renders `-`; it is `null` for every capture older
  than userscript 2.7, so this is the common case, not an edge case.
- **Front-end** — the row navigates by holding a real `<Link>` in the Name cell, styled as plain
  text, with `onRowClick` (from task 02) as the mouse convenience. The hunt name becomes plain text.
- **Front-end** — `lucide-react` is new to `packages/web` and lands here; icons are unicode glyphs
  today (`select.tsx:48`).
- **Front-end** — the Actions column keeps its current inline Rename/Delete buttons in this slice;
  task 05 replaces them with the ⋯ menu. Those buttons must already stop propagation so a click on
  them does not navigate.

## Acceptance criteria
- [ ] `(unit)` a capture row renders Name, Hunt, Duration, Party levels, State, Version and Actions,
      and renders neither `Started` nor a flagged timestamp
- [ ] `(unit)` `formatPartyLevelRange` renders `267–314` for a range and `267` for a single level,
      with no `party lvl` prefix
- [ ] `(unit)` `heterogeneityReasonLabel` renders `consistent`, `level up`, `build change` and
      `imbuement expiry`
- [ ] `(unit)` a row whose `userscriptVersion` is `null` renders `-` in the Version cell
- [ ] `(unit)` the Hunt cell renders plain text and is not a link
- [ ] `(integration)` clicking the capture name on `/captures` navigates to that capture
- [ ] `(integration)` clicking anywhere else in the row navigates to the same capture
- [ ] `(integration)` clicking an Actions button does **not** navigate

## References
- `packages/web/src/features/capture/components/capture-row.component.tsx` — columns, badges and
  the party-level cell.
- `packages/web/src/features/capture/utils/capture-format.util.ts` — `formatPartyLevelRange` and
  `heterogeneityReasonLabel` carry the wording being shortened.
- `packages/web/src/features/capture/pages/capture-report.page.tsx:66` and `:137` — where the two
  dropped facts survive.
- `packages/web/src/shared/ui/select.tsx:48` — the unicode-glyph icons `lucide-react` replaces.
- [docs/architecture-web.md](../../architecture-web.md), [docs/design.md](../../design.md),
  [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
