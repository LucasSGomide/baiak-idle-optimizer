# 06 — capture-diff.page, scroll container and collapsible rows

**Roadmap:** [16](../../roadmap/16-front-end-foundation.md) · **Scope:** front-end · **Depends on:** 02

## Context
- `capture-diff.page.tsx:186-213` is the five-column raw `<table>` that breaks lines — the original
  complaint that started this roadmap item.
- It is the last of the four screens; when it lands, no hand-rolled table remains in the app.

## Technical details
- **Front-end** — rebuild `capture-diff.page.tsx` on Table, Card, Badge and Collapsible from
  `shared/ui/`. No raw `<table>` element survives anywhere in `packages/web/src`.
- **Front-end** — the five-column per-character delta table gets the horizontally scrolling
  container; per-segment deltas move behind expansion rather than being always-on.
- **Front-end** — build the delta table with `@tanstack/react-table`; the column set is fixed and
  repeated per segment.
- **Front-end** — deltas keep their sign and direction affordance; a Badge carries improvement vs
  regression rather than colour alone.
- **Front-end** — `capture-diff.page.integration.test.tsx` (175 lines) is the largest test rewrite
  of the four screens. The capture-picker, both-reports-loaded and error paths all stay covered.
- **Front-end** — `capture-diff.util.ts` and its test are untouched; this task changes rendering
  only, not delta computation.
- **Back-end** — none. No API or contract change, so no codegen run.

## Acceptance criteria
- [x] `(integration)` `capture-diff.page` prompts to pick two captures when either search param is
      missing
- [x] `(integration)` `capture-diff.page` renders one collapsible segment per segment once both
      reports load
- [x] `(integration)` per-character delta rows appear only after a segment's trigger is activated
- [x] `(integration)` `capture-diff.page` renders its error state when either report handler fails
- [x] `(unit)` `capture-diff.util` tests pass unchanged — delta computation is untouched
- [x] `(manual)` the delta table scrolls inside its own container and no cell breaks lines at a
      1280px and a 768px viewport
- [x] `(unit)` a structure test asserts no `<table>`, `<thead>` or `<tbody>` element appears in
      `src/features/**` — every table now comes from `shared/ui/`

## References
- `packages/web/src/features/capture/pages/capture-diff.page.tsx` — the subject; the raw table is at
  lines 186-213 of the pre-move file (path after task 01).
- `packages/web/src/features/capture/utils/capture-diff.util.ts` — untouched by this task.
- `packages/web/src/features/capture/mocks/capture-route.harness.tsx` — the search-param-aware router
  harness the integration tier needs.
- `packages/web/.oxlintrc.json` — `src/**/*.component.tsx` may not import the generated client.
- Density guidance (14px/20px body, compact rows, collapsible detail over side-scroll):
  https://www.setproduct.com/blog/data-table-ui-design

## Implement with
`/web-feature`
