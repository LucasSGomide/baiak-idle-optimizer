# 04 — Tree score endpoint with an optional target

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** back-end · **Depends on:** 02, 03

## Context

- Tasks 02 and 03 produce the two scales in the domain. This is the HTTP surface the tree screen
  recomputes against on **every click**, so it takes the whole held allocation and returns the whole
  tree — one round trip, no per-node calls.
- The ladder endpoint's target handling is the bug this replaces: `talent-planner.page.tsx:36`
  silently ranks against `targets[0]`, a hunt the user never picked and cannot see. Here the target
  is **optional and explicit**.
- Nothing new needs seeding for the target picker: `listTargets` already returns
  `stageBossMonsterId` and `BuildMonsterContextUseCase` already builds a single-monster context.

## Technical details

- **Back-end** — a per-node score endpoint: for a vocation, level, held allocation, filter and
  optional target, every node gets a score, a colour tier and an affordability state. POST, like the
  ladder and evaluation endpoints, because the allocation is too big for a query string — and a read
  all the same.
- **Back-end** — the target is **optional and explicit**. With no target, element weights are flat;
  with one, `weightFor` scales them by measured resistance as it does today. The picker offers a
  hunt or that hunt's declared stage boss — `listTargets` already returns `stageBossMonsterId` and
  `BuildMonsterContextUseCase` already builds a single-monster context, so no seeding is needed.
- **Back-end** — the response carries the two scales **separately** per node, plus the colour tier,
  the affordability state, the held rank and the incremental cost of the next one. It never carries
  a merged score.
- **Back-end** — `unverifiedFields` and `calibratedFields` come back on the response as the ladder
  already does: one says what is guessed, the other what rests on measurement.
- **Back-end** — a use case never imports another use case (non-negotiable 2, gotcha #4). The
  target-context build is shared through the layer both already sit on, not by calling
  `BuildMonsterContextUseCase` from the scoring use case.
- **Back-end** — an illegal held allocation is rejected rather than scored, matching
  `POST trees/:vocation/ladder`'s behaviour.

## Acceptance criteria

- [ ] `(integration)` the response contains one entry per node of the seeded tree — locked, maxed and
      unaffordable nodes included
- [ ] `(integration)` with no target, an element damage node and an equal-value element-agnostic node
      score alike; against a hunt whose monsters resist that element, the element node scores lower
- [ ] `(integration)` a target may be a hunt **or** a monster id, and a hunt's declared stage boss is
      accepted as the monster target with no seeding step
- [ ] `(integration)` the green and blue scores are separate fields on every node and no field
      returns them combined
- [ ] `(integration)` an unknown filter key is a 400, and an unknown hunt or monster a 404
- [ ] `(integration)` an allocation that is illegal for the level is rejected with the same violation
      shape the evaluation endpoint returns, not scored
- [ ] `(integration)` the response names `unverifiedFields` and `calibratedFields`, and a scoring
      that leans on `special_execute` names its assumption
- [ ] `(integration)` of two nodes on the same scale, the higher-scoring one never comes back with a
      worse colour tier — the tier is the API's banding, and it is monotonic in the score
- [ ] `(unit)` the mapper turns domain scores into the DTO without the controller touching a domain
      value object's internals, and every new exposed enum has an explicit shared `enumName`
      (gotcha #2)
- [ ] `(unit)` the scoring use case imports no other use case — asserted against the module's imports,
      not by inspection (non-negotiable 2, gotcha #4)

## References

- `packages/api/src/entry-point/http/controller/talent.controller.ts` — the three existing planner
  endpoints, their `ParseEnumPipe`/`@ApiBody` shape, and the comment on why the DTO must be a value
  import rather than `import type` (gotcha #1).
- `packages/api/src/entry-point/http/dto/marginal-ladder-response.dto.ts` — the request/response pair
  to model this on, including how `unverifiedFields` is exposed.
- `packages/api/src/application/read/build-marginal-ladder.use-case.ts` — how the held allocation,
  the tree, the effects and the target context are assembled today.
- `packages/api/src/application/read/build-monster-context.use-case.ts` and
  `build-hunt-context.use-case.ts` — the two context builders; **do not call either from the new use
  case** (non-negotiable 2, gotcha #4).
- `packages/api/src/application/dao/target-reference.dao.ts:81` — `stageBossMonsterId`, already
  returned by `listTargets`.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts:147` — `weightFor`; with no target
  the element scaling degenerates to flat, which is the behaviour the "no target" case needs.
- `packages/web/src/features/planner/pages/talent-planner.page.tsx:36` — `targets.data?.targets[0]`,
  the silent target this endpoint exists to make explicit.
- `docs/gotchas.md` #1, #2, #4 · non-negotiables 2, 5 (no custom error hierarchy — throw the
  `@nestjs/common` exceptions).
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with

`/api-feature`
