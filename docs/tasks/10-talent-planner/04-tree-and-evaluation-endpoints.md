# 04 — Tree catalog and allocation evaluation endpoints

**Roadmap:** [10](../../roadmap/10-talent-planner.md) · **Scope:** back-end · **Depends on:** 01, 02, 03

## Context
- Siblings 01–03 are pure domain with no way in. This slice is the API surface: read a vocation's
  tree, and evaluate a proposed allocation into cost, legality, stat vector and import code.
- Evaluation is deliberately **not** private to the tree screen. A later roadmap item proposes
  allocations from outside and needs the API to answer *legal or not, and exactly why*, in a form it
  can repair from. That means a 400 carrying one named violation per offending node — never a 500,
  never a silently clamped rank.
- Getting this contract right now is what stops the evaluation logic being reimplemented later
  inside a screen or a second caller.

## Technical details
- **Back-end** — tree catalog: the nodes of a vocation with `cost`, `max`, `kind`, `req` and their
  per-rank effects, so a client can render a tree without holding game data of its own.
- **Back-end** — evaluation takes a vocation, a level and a rank map and returns total cost, unspent
  points, the stat vector (sibling 03) and the build code (sibling 02).
- **Back-end** — an illegal allocation is rejected with **every** violation listed, one entry per
  offending node, each naming the rule it broke. A caller must be able to fix the allocation from
  the response alone.
- **Back-end** — response shaping goes through an `entry-point/http/mapper/`, not a static factory
  on the DTO; doc 17 flagged the older DTO-factory pattern as drift and doc 06 did not add a third.
- **Database** — none; results are computed per request.
- **Dependencies** — none beyond docs 02, 03, 06.
- **Seeders** — none.

## Acceptance criteria
- [ ] `(integration)` the tree catalog returns all five vocations' nodes with `cost`, `max`, `kind`,
      `req` and per-rank effects
- [ ] `(integration)` evaluating a legal allocation returns total cost, unspent points, the stat
      vector and the build code
- [ ] `(integration)` evaluating an illegal allocation returns 400 listing every violation, one
      entry per offending node, each naming the broken rule
- [ ] `(integration)` an unknown node id is rejected by id rather than ignored
- [ ] `(integration)` a rank above a node's `max` is rejected, never clamped
- [ ] `(unit)` the response is built by an entry-point mapper, not a static DTO factory
- [ ] `(integration)` `Vocation` is exposed with the shared `enumName` `'Vocation'` (gotcha #2)
- [ ] `(unit)` the evaluation use case imports no other use case — the tree catalog is reached
      through its DAO, not through the catalog use case (gotcha #4)

## References
- `packages/api/src/domain/value-object/vocation.enum.ts` — the shared `enumName` is `'Vocation'`.
- `docs/gotchas.md` #2 — every exposed enum has an explicit `enumName` shared across all usages.
- `docs/gotchas.md` #4 — a use case never imports another use case.
- Doc 06 as-built: three routes rather than one, because parameter sets differ; and response shaping
  went through `entry-point/http/mapper/target-context.mapper.ts` rather than a DTO factory.
- Non-negotiable #5 — throw the built-in `@nestjs/common` exceptions, from any layer.
- Non-negotiable #7 — repositories speak only domain objects; bespoke read shapes come from a DAO.
- `make codegen` re-emits `packages/api/openapi.json` and the web client; both are committed and CI
  fails if they are stale.
- `docs/architecture-api.md`, `docs/naming.md`.

## Implement with
`/api-feature`
