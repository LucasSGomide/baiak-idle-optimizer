# 06 — Target context contract

Tasks for [roadmap 06](../../roadmap/06-target-context.md).

Task 01 is the shape alone — nothing can be returned before it exists. 02 and 03 are the two
builders that have a data source today: a single monster scaled by the snapshot's variant
multipliers, then a hunt averaged over its spawn pool. 04 puts the contract on the wire and into the
generated client; 05 is the picker every later planner screen reuses.

Out of scope, deliberately:

- `fromOpponent` — no data source (doc 13, parked).
- Boss stat numbers — unresolved (doc 12), so `stage_boss` and `boss_run` carry a stated
  uncertainty instead.
- `saved_context` table — deferred, not dropped. Contexts are derived, and no screen in this item
  names or stores one. Revisit when a planner screen needs named scenarios.
- Composition surfaces (Hunt Run Planner, Boss Run Planner) — moved to
  [roadmap 07](../../roadmap/07-rotation-analysis.md), the first planner there is anything to
  compose.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-target-context-value-object.md) | TargetContext value object and the objective enum | back-end | — | 7/7 | done |
| [02](02-monster-context-builder.md) | fromMonster builder and snapshot variant multipliers | back-end | 01 | 7/7 | done |
| [03](03-hunt-context-builder.md) | fromHunt builder: spawn-weighted averaging and encounter cadence | back-end | 02 | 7/7 | done |
| [04](04-target-context-endpoint.md) | Target context endpoint, DTO and codegen | back-end | 03 | 6/6 | done |
| [05](05-context-picker-component.md) | Context picker component and the report wave layout | front-end | 04 | 7/7 | done |
