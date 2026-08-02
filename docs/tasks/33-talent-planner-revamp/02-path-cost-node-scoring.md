# 02 — Path-cost node scoring on the green scale

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** back-end · **Depends on:** 01

## Context

- The ranking the planner already has is `MarginalLadder`, and it scores **only legal next points**
  — `marginal-ladder.vo.ts:40` says so outright. That is right for a list and wrong for a tree: a
  gradient painted over the whole tree needs a number for every node, including locked ones.
- Per-node greedy is not enough. Divine Caldera sits behind `p_leech` (lifeLeech) and `p_pace`
  (expPct), both weighted zero under a DPS filter, so a greedy walk never unlocks the node the
  hand-built ladder calls core.
- Roadmap 32 proved this is not hypothetical: `attackSpeedPct` measured **0**, so a greedy walk over
  the real Paladin tree now **stalls at Rapid Fire**, a gateway node the tier above depends on.
  `stat-calibration-sanity.integration.test.ts` asserts the stall on purpose. A node worth nothing
  on its own but required to reach something valuable must still be reachable.
- This slice is the **green scale only** — additive stat nodes. `special_*` scoring is task 03, and
  the two must not be summed.

## Technical details

- **Back-end** — a per-node score: for a vocation, level, held allocation, filter and optional
  target, every node gets a score, a colour tier and an affordability state. The ladder scores only
  *legal next points*; this scores the whole tree including locked nodes, which is what makes a
  gradient possible.
- **Back-end** — score is **path cost**: value gained ÷ (incremental rank cost + cheapest unmet
  prerequisite chain). Per-node greedy is not enough — Divine Caldera sits behind `p_leech`
  (lifeLeech) and `p_pace` (expPct), both weighted zero under a DPS filter, so greedy never unlocks
  the node the hand-built ladder calls core. Path cost reaches it for one extra point.
  Prerequisites are **ANY-of** (`talent-node.vo.ts`), so the cheapest chain
  takes the cheaper of two branches, and a prerequisite that is itself locked contributes its own
  chain transitively. Unlocking costs one rank of a prerequisite, not maxing it.
- **Back-end** — the incremental rank cost is `costAtRank(r+1) − costAtRank(r)`, never the node's
  flat `cost`, exactly as the ladder prices it. Ranking on the flat cost inverts a small held at
  rank 9 against the same node at rank 1.
- **Back-end** — affordability is a first-class node state, not something inferred from the score:
  budget is the level, one point per level (`talent-tree.vo.ts:78`), and maxing every DPS-relevant
  Paladin small costs 2,350 points against ~300 at level 300. The cheap smalls never run out.
- **Back-end** — the colour tier is decided here, server-side, and the API returns it. Normalising
  scores client-side is arithmetic over a rule and `planner-calculation.architecture.test.ts`
  already fails the build for it (non-negotiable 9).
- **Back-end** — a node the filter scores nothing is **unrated**, not zero. Dark green means "bad
  pick", and unrated is not that; an unrated node carries no tier.

## Acceptance criteria

- [ ] `(unit)` every node of the tree appears in the result, including nodes whose prerequisites are
      unmet and nodes already at max rank — the deliberate opposite of `MarginalLadder`
- [ ] `(unit)` for a node whose prerequisites are already met, the score equals the value gained
      divided by the incremental rank cost, agreeing with the ladder's `scorePerPoint` for the same
      input
- [ ] `(unit)` a locked node's denominator adds the cheapest unmet prerequisite chain: with two
      ANY-of prerequisites of different cost, the cheaper one is used
- [ ] `(unit)` an unmet prerequisite that is itself locked contributes its own chain, so the cost is
      transitive rather than one level deep
- [ ] `(unit)` a chain is priced at one rank of each prerequisite, not at their full cost
- [ ] `(unit)` a valuable node behind two zero-weighted prerequisites scores above zero — the Divine
      Caldera case, which per-node greedy scores at nothing
- [ ] `(integration)` over the **real seeded** Paladin tree under the measured calibration, the
      gateway node Rapid Fire is reachable: the tier above it is scored and the walk does not stall
      as `stat-calibration-sanity.integration.test.ts` records greedy doing
- [ ] `(unit)` affordability is reported per node — affordable now, unaffordable within the
      remaining budget, or locked — independently of the score
- [ ] `(unit)` a node no weight in the filter touches is reported unrated, distinguishable from a
      node scored zero
- [ ] `(unit)` the result names every unverified term the scores leaned on, and refuses to be built
      unrated-but-silent, as `MarginalLadder.create` already refuses

## References

- `packages/api/src/domain/value-object/marginal-ladder.vo.ts:40` — states outright that only legal
  next points appear; this is the deliberate opposite and needs its own read. Its `deltaFor` and
  `prerequisitesMet` are the pieces to reuse rather than re-derive.
- `packages/api/src/domain/value-object/talent-node.vo.ts` — the cost model (smalls accumulate at
  `cost × r(r+1)/2`, notables flat) and the **ANY-of** prerequisite rule, verified against a real
  in-game build; `wiki/05-arvore-de-talentos.md` claims all-of and is wrong.
- `packages/api/src/domain/value-object/talent-tree.vo.ts:78` — budget is the level, one point per
  level, which is what makes affordability a first-class node state.
- `packages/api/src/application/read/stat-calibration-sanity.integration.test.ts` — the recorded
  greedy stall this task has to get past. It asserts the stall on purpose; do not weaken it.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts` — `scoreStatDelta`,
  `UNVERIFIED_STAT_KEYS`, `DAMAGE_MODEL`; the score is a ranking and never a damage figure.
- `builds/rp-183-divine-hybrid-spear-shield.md:95` — Double Shot at ~300 and Divine Caldera core
  early; the expert judgement to sanity-check against, not an input.
- Maxing every DPS-relevant Paladin small costs 2,350 points against ~300 at level 300 — why
  affordability is shown rather than inferred from colour.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with

`/api-feature`
