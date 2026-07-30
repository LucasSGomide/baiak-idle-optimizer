# 05 — Marginal ladder against a target context

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** 03, 04

## Context
- 34 unspent talent points are sitting idle across the party because deciding where they go means
  reading three markdown files. The ladder replaces that hand-typed list with a function: for a
  given snapshot and target, rank every legal next point by value per point spent.
- It has to be recomputed, not written down. One point per level, and the paladin gained 8 levels in
  a single 123-minute capture — a ladder that is not recalculated goes stale within hours.
- The damage formula is not documented. That is a real blocker, and the response to it is doc 06's:
  name the terms the model cannot pin down in `unverifiedFields` and never return an affected number
  bare. A confidently wrong ranking is worse than an openly uncertain one.

## Technical details
- **Back-end** — marginal ladder: for a given snapshot and `TargetContext`, rank every legal next
  point by damage (or the selected objective) per point spent.
- **Back-end** — the objective is the existing shared `PlannerObjective` from doc 06
  (`dps | sustain | ehp | xp_per_hour | gold_per_hour`). Do not introduce a second objective enum.
- **Back-end** — a node is on the ladder only if taking one more rank is legal: prerequisites
  satisfied under the ANY-of rule, rank below `max`, and the point affordable within the budget.
- **Back-end** — every term the damage model cannot pin down is named in `unverifiedFields` and the
  affected figure is never returned without it, per ground rule 4 and doc 06's precedent.
- **Database** — none; results are computed per request and are cacheable by
  `(context hash, snapshot id)`.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [ ] `(unit)` the ladder ranks every legal next point by the selected `PlannerObjective` per point spent
- [ ] `(unit)` a node whose ANY-of prerequisite is unmet is absent from the ladder
- [ ] `(unit)` a node already at `max` rank is absent from the ladder
- [ ] `(unit)` a next rank costing more than the remaining budget is absent from the ladder
- [ ] `(unit)` any term the damage model cannot pin down is named in `unverifiedFields`, and
      construction rejects a result that leaves such a figure undefined without naming it
- [ ] `(integration)` the ladder endpoint takes a snapshot, a target context and an objective, and
      returns the ranked next points
- [ ] `(unit)` the use case imports no other use case (gotcha #4)

## References
- `packages/api/src/domain/value-object/planner-objective.enum.ts` — the shared objective from doc
  06; its doc comment states it exists so "optimize for" is a parameter, not a fork in the code.
- `packages/api/src/domain/value-object/target-context.vo.ts` — resistance profile, incoming damage
  mix, effective HP and expected fight duration; `unverifiedFields` is the established uncertainty
  mechanism and `isUncertain` is derived from it.
- Doc 06 as-built: uncertainty is a named field list, not a boolean — an unverified field is a
  positive declaration, and construction rejects an undefined number that is not named.
- Monk `Guiding Presence` (100 pts): `exp +5%, loot +5%`, description says it guides *the group*. If
  party-wide it is the best-value node in the game per account. **Untested.** Its ranking under
  `xp_per_hour` / `gold_per_hour` turns on that unresolved scope — treat it as an unverified term.
- Sorcerer `Momentum`: 18% chance on auto-attack to cut 2s off every spell cooldown against a 2s
  attack-group cooldown — a proc erases the wait rather than shortening it, so its value is not
  linear in rank and a naive per-rank sum overstates it.
- One point per level; the paladin gained 8 levels in a single 123-minute capture.
- `builds/rp-183-divine-hybrid-spear-shield.md` — the hand-built ladder this must reproduce and then
  supersede.
- **Blocker:** the damage formula is not documented — how atk, skill, attribute percentages and
  resistances combine must be fitted against captures or extracted from the bundle. Shared with doc 08.
- Ground rule 4 — objective functions state their assumptions inline.
- `docs/gotchas.md` #4, `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
