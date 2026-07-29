# 18 — Character sync button

Tasks for [roadmap 18](../../roadmap/18-character-sync-button.md).

The seam is the wire. Task 01 leaves the repo green on its own — the endpoint is callable and the
generated client is committed with nothing consuming it. Task 02 is then pure front-end against a
contract that already ships.

The token-failure requirement is split across both on purpose: 01 proves an expired `BAIAK_TOKEN`
reaches the wire as a 401 distinct from a 502, and 02 renders that distinction instead of "request
failed". Throttling lands in 02 — a disabled button is the only mitigation this item ships, because
nothing rate-limits the game API server-side.

| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-snapshot-endpoint.md) | POST /characters/snapshot, DTO, mapper and codegen | back-end | — | 3/6 | in-progress |
| [02](02-sync-button.md) | Sync button on the characters screen | front-end | 01 | 6/6 | done |

Task 01's three unticked criteria are the integration ones: the tests are written in
`character.controller.integration.test.ts` but have not been run to completion yet.
`pnpm --filter api test:integration` closes them out.
