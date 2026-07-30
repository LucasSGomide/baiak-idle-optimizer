# 07 — Tree planner screen

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** front-end · **Depends on:** 04, 05

## Context
- Everything the planner knows is behind an API by this point. This slice is the surface that makes
  it usable: pick a vocation, click nodes to rank them, watch cost and unspent points move, read the
  ladder, copy the import code.
- The screen is deliberately dumb. Cost, legality, the stat vector, the ladder and the code all come
  from the API — non-negotiable #9 means no rule-shaped calculation lands here, and the temptation
  to compute cost client-side "just for the live counter" is exactly what that rule exists to stop.
- It joins the existing `planner/` feature folder created by doc 06 rather than starting a new one,
  so it reuses the context picker instead of growing a second way to choose a target.

## Technical details
- **Front-end** — tree planner: five vocations, click to rank, live cost, live ladder, unspent
  points inline, generated import code.
- **Front-end** — lives in the existing `planner/` feature folder from doc 06 and reuses its context
  picker component; it does not start a sibling folder.
- **Front-end** — an illegal allocation surfaces the API's named violations against the offending
  nodes rather than a generic error toast.
- **Front-end** — the allocation is client state; nothing is persisted, since a build round-trips
  through its import code.
- **Database** — none.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [ ] `(e2e)` selecting a vocation renders its tree, and clicking a node raises its rank
- [ ] `(e2e)` total cost and unspent points update on every rank change
- [ ] `(e2e)` the generated import code is displayed and can be copied
- [ ] `(e2e)` an illegal allocation surfaces the API's violation against the offending node
- [ ] `(integration)` the ladder panel renders the ranked next points for the selected objective and
      target context, against MSW
- [ ] `(unit)` the screen performs no rule-shaped calculation — cost, legality, ladder and code all
      come from the API (non-negotiable #9)
- [ ] `(unit)` `planner-imports.architecture.test.ts` passes with the new files in place

## References
- Doc 06 as-built: the front-end landed as a new `planner/` feature — picker, summary, page,
  formatters and its own `planner-imports.architecture.test.ts`. Every later planner screen joins it
  rather than starting a folder.
- Non-negotiable #9 — the front-end is dumb: formatting and trivial reduces only. Rule-shaped
  calculation belongs to the API.
- `packages/web/.oxlintrc.json` encodes cross-feature import rules and the generated-client rule as
  `no-restricted-imports`; a violation names its gotcha and the fix is moving the code, never adding
  an override.
- The web API client is generated — `make codegen` regenerates `packages/web/src/api/generated`, and
  CI fails if it is stale.
- `packages/web` runs Vitest + jsdom, with its integration tier on MSW. Playwright E2E in
  `packages/web/e2e` is not scaffolded yet — the `(e2e)` criteria here are the first that need it.
- `docs/architecture-web.md`, `docs/naming.md`.

## Implement with
`/web-feature`
