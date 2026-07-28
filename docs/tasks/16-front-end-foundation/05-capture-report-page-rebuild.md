# 05 — capture-report.page and collapsible segment detail

**Roadmap:** [16](../../roadmap/16-front-end-foundation.md) · **Scope:** front-end · **Depends on:** 02

## Context
- `capture-report.page.tsx` and the 137-line `report-segment.component.tsx` render every segment's
  per-character detail always-on, which is the data that will not collapse.
- Collapsible rows are one of the two stated fixes; this is the screen they matter most on.

## Technical details
- **Front-end** — rebuild `capture-report.page.tsx` and `report-segment.component.tsx` on Table,
  Card, Badge and Collapsible from `shared/ui/`. Partial adoption means two visual styles, so no raw
  `<table>` element survives in either file.
- **Front-end** — per-segment detail moves behind expansion rather than being always-on. The segment
  summary (label, xp/h, gold/h) stays visible; the per-character breakdown opens.
- **Front-end** — the per-character table gets the horizontally scrolling container so a wide row
  never breaks lines.
- **Front-end** — build the per-character table with `@tanstack/react-table` where the column set is
  fixed and repeated; a plain Table is fine for the summary block.
- **Front-end** — `capture-report.page.integration.test.tsx` asserts against the current markup;
  rewriting its queries is the bulk of this task. Detail now behind expansion must be asserted after
  the trigger is activated.
- **Front-end** — the page keeps reaching the generated client directly; the segment component keeps
  rendering from props. The `.oxlintrc.json` component ban must stay green without an override.
- **Back-end** — none. No API or contract change, so no codegen run.

## Acceptance criteria
- [x] `(unit)` `report-segment` renders its segment summary without the per-character breakdown on
      first render
- [x] `(unit)` `report-segment` reveals the per-character rows after its trigger is activated
- [x] `(unit)` `report-segment` still renders from props alone — no generated-client import
- [x] `(integration)` `capture-report.page` renders one collapsible segment per segment in the
      report returned by the MSW handler
- [x] `(integration)` `capture-report.page` renders its error state when the report handler fails
- [x] `(manual)` the per-character table scrolls inside its own container — the page body never
      scrolls sideways at a 1280px and a 768px viewport

## References
- `packages/web/src/features/capture/pages/capture-report.page.tsx` and
  `components/report-segment.component.tsx` — the subjects (paths after task 01).
- `packages/web/src/features/capture/mocks/capture-report.mock.ts` and
  `mocks/capture-route.harness.tsx` — the fixture and the router harness the integration tier needs.
- `packages/web/.oxlintrc.json` — `src/**/*.component.tsx` may not import the generated client.
- Density guidance (14px/20px body, compact rows, collapsible detail over side-scroll):
  https://www.setproduct.com/blog/data-table-ui-design

## Implement with
`/web-feature`
