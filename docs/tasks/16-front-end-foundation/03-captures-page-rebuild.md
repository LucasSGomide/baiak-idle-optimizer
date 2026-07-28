# 03 — captures.page on the primitives

**Roadmap:** [16](../../roadmap/16-front-end-foundation.md) · **Scope:** front-end · **Depends on:** 02

## Context
- `captures.page.tsx` and `capture-row.component.tsx` are a hand-rolled `<table>`, the pattern
  repeated on every other screen.
- It is the smallest of the four screens, so it is where the Table + row conventions the other three
  copy get settled.

## Technical details
- **Front-end** — rebuild `captures.page.tsx` and `capture-row.component.tsx` on Table, Card and
  Badge from `shared/ui/`. Partial adoption means two visual styles, so no raw `<table>` element
  survives in either file.
- **Front-end** — the capture list is columnar and wide: it gets the horizontally scrolling table
  container, not a squeezed layout.
- **Front-end** — reason and party level range read as Badges rather than as bare text.
- **Front-end** — `captures.page.integration.test.tsx` and `capture-row.component.test.tsx` assert
  against the current markup; rewriting their queries is the bulk of this task, not the styling.
  Prefer role-based queries (`getByRole('table')`, `getByRole('row')`) so the next restyle does not
  rewrite them again.
- **Front-end** — the page keeps reaching the generated client directly; the component keeps
  rendering from props. The `.oxlintrc.json` component ban must stay green without an override.
- **Back-end** — none. No API or contract change, so no codegen run.

## Acceptance criteria
- [x] `(unit)` `capture-row.component` renders its capture's reason and party level range as Badges
- [x] `(unit)` `capture-row.component` still renders from props alone — no generated-client import
- [x] `(integration)` `captures.page` renders one table row per capture returned by the MSW handler
- [x] `(integration)` `captures.page` renders its empty state when the handler returns no captures
- [x] `(integration)` `captures.page` renders its error state when the handler fails
- [x] `(manual)` the table scrolls horizontally inside its own container — the page body never
      scrolls sideways at a 1280px and a 768px viewport

## References
- `packages/web/src/features/capture/pages/captures.page.tsx` and
  `components/capture-row.component.tsx` — the subjects (paths after task 01).
- `packages/web/src/features/capture/mocks/capture.msw.mock.ts` — the handlers the integration tier
  runs against.
- `packages/web/.oxlintrc.json` — `src/**/*.component.tsx` may not import the generated client.
- Density guidance (14px/20px body, compact rows, collapsible detail over side-scroll):
  https://www.setproduct.com/blog/data-table-ui-design

## Implement with
`/web-feature`
