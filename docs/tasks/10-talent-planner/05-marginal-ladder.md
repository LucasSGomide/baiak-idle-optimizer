# 05 — Marginal ladder against a target context

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** 03, 04

> **Re-scoped 2026-07-30** after [`docs/explorations/07-damage-formula.md`](../../explorations/07-damage-formula.md).
> The damage formula was investigated rather than assumed. Resistance is now **proven exactly**
> (`dealt = floor(base × (1 − resist/100))`, verified against 7,179 recorded hits); the base damage
> roll is **not** derivable — the client provably has no damage roll in it, and the captures we hold
> lack exact stats. So the ladder ranks by the **stat delta a point buys**, weighted by the target's
> proven resistance profile, and names every unverified combination term rather than emitting a
> fabricated damage number. Data collection to close the gap is planned in
> [`docs/damage-formula-data-collection.md`](../../damage-formula-data-collection.md).

## Context
- 34 unspent talent points are sitting idle across the party because deciding where they go means
  reading three markdown files. The ladder replaces that hand-typed list with a function: for a
  given allocation and target, rank every legal next point by what it buys per point spent.
- It has to be recomputed, not written down. One point per level, and the paladin gained 8 levels in
  a single 123-minute capture — a ladder that is not recalculated goes stale within hours.
- A confidently wrong ranking is worse than an openly uncertain one. The ladder therefore ranks by a
  quantity it can actually defend — the stat delta, weighted by resistance where the element is
  known — and states in `unverifiedFields` that the absolute damage figure is not modelled.

## Technical details
- **Back-end** — for a given allocation and `TargetContext`, rank every **legal next point** by the
  selected objective's weighted stat delta per point spent.
- **Back-end** — the objective is the existing shared `PlannerObjective` from doc 06
  (`dps | sustain | ehp | xp_per_hour | gold_per_hour`). Do not introduce a second objective enum.
- **Back-end** — a node is on the ladder only if taking one more rank is legal: prerequisites
  satisfied under the ANY-of rule, rank below `max`, and the point affordable within the budget.
- **Back-end** — the incremental cost of a rank is `costAtRank(r+1) − costAtRank(r)`, never the
  node's flat `cost`: a small's ranks get progressively more expensive and ranking on the flat price
  would put a rank-9 node above a rank-1 one that costs a tenth as much.
- **Back-end** — **element-tagged stats are weighted by the proven resistance law.** `dmg_<element>`
  scales by `(1 − resist/100)` against the target's profile, and `absorb_<element>` by the target's
  incoming damage mix. This half of the model is verified and is *not* listed as unverified.
- **Back-end** — every term whose combination rule is unverified (`atkPct`, `critChance`,
  `spellDmgPct`, `attackSpeedPct`, …) is named in `unverifiedFields`, and construction rejects a
  ladder that leaves a score undefined without naming a term — doc 06's precedent for
  `expectedFightDurationMs`.
- **Back-end** — the score is explicitly a **relative ranking, not a damage number**. It is never
  presented as dps, and the response says so.
- **Database** — none; results are computed per request and are cacheable by
  `(context hash, allocation)`.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` the ladder ranks every legal next point by the selected `PlannerObjective`'s weighted
      stat delta per point spent, best first
- [x] `(unit)` a node whose ANY-of prerequisite is unmet is absent from the ladder
- [x] `(unit)` a node already at `max` rank is absent from the ladder
- [x] `(unit)` a next rank costing more than the remaining budget is absent from the ladder
- [x] `(unit)` the incremental cost of a small's next rank is `costAtRank(r+1) − costAtRank(r)`, not
      its flat `cost`
- [x] `(unit)` `dmg_<element>` is weighted by the target's resistance under the proven law, so the
      same node ranks differently against a resistant and a vulnerable target
- [x] `(unit)` every unverified term that contributed to a score is named in `unverifiedFields`, and
      construction rejects a score that is undefined while nothing is named
- [x] `(integration)` the ladder endpoint takes an allocation, a hunt, an objective and a level, and
      returns the ranked next points with their uncertainty stated
- [x] `(unit)` the use case imports no other use case (gotcha #4)

## References
- [`docs/explorations/07-damage-formula.md`](../../explorations/07-damage-formula.md) — what is
  proven (resistance), what is ruled out (the bundle), and what is blocked (the base roll).
- [`docs/damage-formula-data-collection.md`](../../damage-formula-data-collection.md) — the hunting
  plan that would let this task be upgraded to a real damage-per-point ranking.
- `packages/api/src/domain/value-object/planner-objective.enum.ts` — the shared objective from doc 06.
- `packages/api/src/domain/value-object/target-context.vo.ts` — resistance profile, incoming damage
  mix, and `unverifiedFields` as the established uncertainty mechanism.
- Doc 06 as-built: uncertainty is a named field list, not a boolean — construction rejects an
  undefined number that is not named.
- Monk `Guiding Presence` (100 pts): `exp +5%, loot +5%`, description says it guides *the group*.
  **Untested.** Its ranking under `xp_per_hour` / `gold_per_hour` turns on that unresolved scope.
- Sorcerer `Momentum`: a proc that erases a cooldown rather than shortening it, so its value is not
  linear in rank — a naive per-rank sum overstates it.
- Ground rule 4 — objective functions state their assumptions inline.
- `docs/gotchas.md` #4, `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
