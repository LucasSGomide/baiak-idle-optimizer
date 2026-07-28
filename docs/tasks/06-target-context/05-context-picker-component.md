# 05 — Context picker component and the report wave layout

**Roadmap:** [06](../../roadmap/06-target-context.md) · **Scope:** front-end · **Depends on:** 04

## Context
- The picker is the one control every planner screen reuses to say "what am I fighting", so it
  lands with the contract rather than with whichever planner is built first.
- Riding along: the capture report shows boss and trash waves side by side, which reads as a
  comparison of two things rather than a run. Stack them — trash first, boss last.

## Technical details
- **Front-end** — a context picker component reused by every planner screen: target (hunt or single
  monster), `variant`, and the objective. It emits the selection; it does not compute a context.
- **Front-end** — targets and enum values come from the generated client, never from a hardcoded
  list — a new hunt or a new objective must appear without a front-end change.
- **Front-end** — the page reaches the generated client; the picker component renders from props and
  emits callbacks, so `.oxlintrc.json`'s component ban on the generated client stays green without
  an override (gotcha #5).
- **Front-end** — the picker is dumb: display formatting only, no rule-shaped calculation
  (non-negotiable 9). Building a context is the API's job, done in tasks 02–04.
- **Front-end** — composition surfaces (Hunt Run Planner, Boss Run Planner) are **not** in this
  slice; they moved to roadmap 07, the first planner there is anything to compose.
- **Front-end** — `capture-report.page.tsx:86` renders the segments in a `grid gap-4 lg:grid-cols-2`
  with boss first and trash second. It becomes a stacked column of full-width rows, trash then boss,
  with the blended segment still last and still out of the way.
- **Front-end** — `capture-diff.page.tsx` already stacks its segments; its order comes from the
  API's `diff.segments`, so check it reads trash-then-boss and fix the ordering at the render site
  if it does not.
- **Front-end** — `capture-report.page.integration.test.tsx` asserts against the current markup;
  order-sensitive queries move with the layout.
- **Back-end** — none.
- **Database** — none.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` the picker renders the targets, variants and objectives it is given and emits the
      selection on change, without importing the generated client
- [x] `(integration)` the picker's page renders the targets and objective values served by the MSW
      handler — no hardcoded list
- [x] `(integration)` the picker's page renders its error state when the target list handler fails
- [x] `(unit)` the picker renders every numeric value exactly as the API returned it — no derived or
      recomputed figure in its output (non-negotiable 9)
- [x] `(unit)` the report page renders trash above boss in a single column at every breakpoint, with
      the blended segment last
- [x] `(unit)` a report with only one segment renders it full width with no empty slot
- [x] `(unit)` the diff page renders its segments trash first, boss last

## References
- `packages/web/src/features/capture/pages/capture-report.page.tsx:86` — the `lg:grid-cols-2` block
  being stacked, boss rendered before trash today.
- `packages/web/src/features/capture/pages/capture-diff.page.tsx:191` — segments already stacked,
  ordered by the API response.
- `packages/web/src/features/capture/components/report-segment.component.tsx` — renders from props;
  the panel being restacked, unchanged internally.
- `packages/web/src/features/capture/mocks/` — the fixtures and router harness the integration tier
  needs; the picker feature gets its own.
- `packages/web/.oxlintrc.json` — cross-feature imports and the generated-client ban on
  `src/**/*.component.tsx`.
- [docs/gotchas.md](../../gotchas.md) #5 (inject front-end dependencies through hooks).
- [docs/architecture-web.md](../../architecture-web.md), [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
