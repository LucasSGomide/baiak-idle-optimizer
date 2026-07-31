# 01 — Talent tree domain: cost model and prerequisites

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** —

## Context
- Every other slice in this item sits on two rules: what an allocation costs, and whether it is
  legal. Neither exists in TypeScript today — both live in a Python script that nothing reads
  programmatically.
- The rules are not obvious. Small nodes cost `cost × rank × (rank+1) / 2` cumulatively while
  notables are flat, and prerequisites are **ANY-of**, not all-of — which makes deep nodes far
  cheaper to reach than the wiki claims. Getting either wrong silently produces builds that the game
  rejects.
- This slice is pure domain plus the read path that feeds it. No endpoint, no encoder, no stat
  vector — those are siblings 02, 03 and 04.
- A later roadmap item will hand externally-proposed allocations to these rules for validation, so
  a rejection has to name the offending node and the rule it broke, not just fail.

## Technical details
- **Back-end** — cost model: smalls `cost × rank × (rank+1) / 2`, notables flat. Prerequisites use
  the corrected **ANY-of** rule, which makes deep nodes far cheaper to reach than first assumed.
- **Back-end** — one point per level; the budget for an allocation is derived from the character
  level, and a level of `F` means all points unlocked.
- **Back-end** — a validation result is a list of named violations, not a boolean. Each entry
  identifies the node and the rule (`unknown id`, `rank exceeds max`, `missing prerequisite`,
  `over budget`).
- **Database** — `talent_node` / `talent_node_effect` from doc 02, already seeded (~400 nodes across
  five vocations). This slice adds the read path only; no migration.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` a small node at rank `r` costs `cost × r × (r+1) / 2`, and rank 0 costs 0
- [x] `(unit)` a notable costs its flat `cost` at rank 1 and 0 at rank 0
- [x] `(unit)` full-tree cost matches the simulator exactly: Knight 4,745 · Sorcerer 4,315 · Monk 4,425
- [x] `(unit)` a node with a non-empty `req` is legal when at least one req node holds ≥1 rank
- [x] `(unit)` a node with a non-empty `req` and no ranked req node is rejected, the violation naming
      the node and every acceptable prerequisite
- [x] `(unit)` a rank above the node's `max` is rejected with the node named
- [x] `(unit)` an allocation costing more than the level budget is rejected reporting spent and available
- [x] `(unit)` an allocation costing less than the budget is legal and reports the unspent points
- [x] `(integration)` the talent tree DAO returns all five vocations' nodes with `cost`, `max`,
      `kind` and `req`
- [x] `(unit)` the domain imports no Drizzle schema (gotcha #3)

## References
- `.claude/skills/tibia-idle-build/scripts/buildcode.py` — `rank_cost`, `node_cost` and `validate`
  are the reference implementation; port the rules, not the CLI.
- `.claude/skills/tibia-idle-build/scripts/nodes.json` — node shape is
  `{name, tier, col, kind, cost, max, req, per_rank}`; `full_tree_cost` per vocation is the fixture
  for the full-tree assertion.
- The ANY-of rule was verified against a real in-game Paladin build (2026-07-24) holding Marksman
  without Positional Tactics, Volley without Sharpshooter, Zealot without Divine Grace and
  Relentless without Crusader. `wiki/05-arvore-de-talentos.md` claims all-of; it is wrong.
- `wiki/05-arvore-de-talentos.md` and `wiki/06-arvores-knight-sorcerer-monk.md` — prose reference
  for the trees themselves.
- Re-extraction reproduced the hand-built Paladin and Druid trees with 0 semantic differences across
  80 nodes.
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.
- `docs/architecture-api.md`, `docs/naming.md`.
- Non-negotiable #5 — throw the built-in `@nestjs/common` exceptions, no custom hierarchy.

## Implement with
`/api-feature`
