# 47 — Boss filter controls and grid polish

Sliced by what can break. 01 is the only task with a new dependency and the only thing both filters
need, so it ships alone. 02 is the half that cannot change a filter result — `deals` is already an
array and the level cap is pure deletion. 03 is the half that changes what the query *means*, and
depends on 02 only because both rewrite the same file. 04 touches the page grid and the card
wrapper, and is independent of all three.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-multi-select-primitive.md) | Shared multi-select primitive | front-end | — | 8/8 | done |
| [02](02-deals-dropdown-drop-level-cap.md) | Deals as a dropdown, "Level at most" removed | front-end | 01 | 0/5 | not-started |
| [03](03-softest-to-multi-select-sort.md) | "Softest to" as a multi-select sort | front-end | 02 | 0/8 | not-started |
| [04](04-three-column-grid-equal-heights.md) | Three-column grid, equal collapsed card heights | front-end | — | 0/6 | not-started |
