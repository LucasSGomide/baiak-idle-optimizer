# 06 — Respec projection

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** 05

## Context
- The ladder answers "where does the next point go". Respec answers the harder question: "is
  tearing down what I have worth it". Those are different calculations — one is marginal, one is a
  whole-build swap — and the second is the one that stops a bad respec.
- A projection is a diff of two stat vectors plus a point accounting, both of which siblings 03 and
  01 already produce. The work here is the comparison and its honesty, not new maths.
- The same damage-formula gap that limits the ladder limits this. A projection that quietly presents
  a modelled damage delta as fact is the failure mode to avoid.

## Technical details
- **Back-end** — respec projection: from current allocation to a proposed one, with the uncertainty
  on any term the model cannot pin down stated explicitly.
- **Back-end** — output is a per-stat delta over the doc 03 stat vector shape, plus the point cost
  of the proposed allocation and the points freed by abandoning the current one.
- **Back-end** — the proposed allocation is validated against the snapshot's level budget before any
  projection is computed; an illegal proposal is rejected, not projected.
- **Database** — none. A plan is a stat vector plus a rank map, never an identity used for grouping,
  so nothing is persisted.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [ ] `(unit)` the projection reports a per-stat delta between current and proposed over the doc 03
      stat vector shape
- [ ] `(unit)` it reports the point cost of the proposed allocation and the points freed by the current one
- [ ] `(unit)` a stat present in one allocation and absent from the other appears in the delta rather
      than being dropped
- [ ] `(integration)` a proposed allocation that is illegal for the snapshot's level is rejected with
      its violations, and no projection is returned
- [ ] `(unit)` uncertain terms are named in `unverifiedFields` and no affected figure is returned bare
- [ ] `(unit)` the use case imports no other use case (gotcha #4)

## References
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts` — the stat vector shape the
  delta is computed over.
- `packages/api/src/domain/value-object/target-context.vo.ts` — `unverifiedFields` is the established
  uncertainty mechanism; doc 06 as-built explains why it is a named list rather than a boolean.
- **Blocker:** the damage formula is not documented; shared with doc 08 and with sibling 05.
- Ground rule 4 — objective functions state their assumptions inline.
- `docs/gotchas.md` #4, `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
