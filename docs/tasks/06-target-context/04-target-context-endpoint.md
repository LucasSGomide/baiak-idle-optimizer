# 04 — Target context endpoint, DTO and codegen

**Roadmap:** [06](../../roadmap/06-target-context.md) · **Scope:** back-end · **Depends on:** 03

## Context
- The contract is only shared once it is on the wire — the picker in task 05 and every later planner
  read the same JSON shape.
- Exposing the enums here is what makes "optimize for" a parameter in the generated web client
  rather than a string each screen retypes.

## Technical details
- **Back-end** — a read endpoint returning a `TargetContext` for a hunt or a single monster, taking
  the target and the `variant` as parameters.
- **Back-end** — an endpoint listing the pickable targets (hunts and their stage bosses) so the
  front-end never hardcodes a target list.
- **Back-end** — the response DTO mirrors the domain value object: `kind`, resistance profile,
  effective HP, incoming damage mix, expected fight duration, monster count, spawn cadence, and the
  uncertainty flag with the fields it covers.
- **Back-end** — `kind` and the objective enum are exposed through the DTO with the same explicit
  `enumName` used in `domain/` — one name across all usages (gotcha #2, non-negotiable 3). Nullable
  properties state their `type` (gotcha #7).
- **Back-end** — the objective is exposed as an enum on the contract even though nothing consumes it
  yet; a planner added later must not have to change the shape to use it.
- **Back-end** — `make codegen` re-emits `packages/api/openapi.json` and the web client, both
  committed; CI fails if either is stale.
- **Database** — none.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [x] `(integration)` requesting a hunt target returns its context with every field populated
- [x] `(integration)` requesting a monster target with a variant returns the variant-scaled context,
      and an unverified `stage_boss` reports its uncertainty in the response
- [x] `(integration)` an unknown target returns 404 and an invalid `variant` returns 400, both
      through the global exception filter
- [x] `(integration)` the target list endpoint returns the hunts and their stage bosses
- [x] `(unit)` the DTO declares `enumName` on `kind` and the objective enum matching the domain
      values (gotcha #2)
- [x] `(integration)` `make codegen` reports no drift after the endpoint lands

## References
- Keeping the context immutable and serializable makes every planner result cacheable by
  `(context hash, snapshot id)` — the response carries the snapshot id it was derived from.
- `entry-point/http/controller/capture.controller.ts` and
  `entry-point/http/dto/capture-report-response.dto.ts` — the controller and DTO pair to model on.
- `entry-point/http/decorator/api-enums.decorator.ts` — how exposed enums are declared here.
- `entry-point/http/filters/global-exception.filter.ts` — 404/400 shaping.
- [docs/gotchas.md](../../gotchas.md) #2 (`enumName`) and #7 (a nullable `@ApiProperty` must state
  its `type`).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
