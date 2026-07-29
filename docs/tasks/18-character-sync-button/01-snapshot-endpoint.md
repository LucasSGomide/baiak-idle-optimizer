# 01 — POST /characters/snapshot, DTO, mapper and codegen

**Roadmap:** [18](../../roadmap/18-character-sync-button.md) · **Scope:** back-end · **Depends on:** —

## Context
- Snapshotting is CLI-only, so nothing in the browser can trigger it.
- The wire is the seam: once the endpoint exists and the client is regenerated, the button in task
  02 is pure front-end work against a contract that already ships.

## Technical details
- **Back-end** — `POST /characters/snapshot` over `SnapshotCharactersUseCase`, returning the
  `{ seen, inserted, deduplicated }` it already produces.
- **Back-end** — the response DTO gets a mapper under `entry-point/http/mapper/`, not a static
  factory — doc 17 recorded static DTO factories as drift and this must not add a third.
- **Back-end** — nothing moves into the endpoint that the CLI would then miss.
  `snapshot-characters.cli.ts` and the endpoint are two shells over one use case, and roadmap 04's
  capture hooks are a third caller. The use case itself is unchanged by this task.
- **Back-end** — an expired or missing `BAIAK_TOKEN` surfaces as its own failure, distinct from a
  generic error. `BaiakGameHttpAdapter` already throws `UnauthorizedException` for both token cases
  and `BadGatewayException` for every other game-API failure, so the distinction is 401 vs 502 and
  the task is to prove it reaches the wire, not to invent it.
- **Back-end** — the endpoint is atomic without a `withTransaction` call: `transaction.interceptor.ts`
  opens one transaction per request. The CLI wraps its own because it has no request.
- **Back-end** — `make codegen` re-emits `packages/api/openapi.json` and
  `packages/web/src/api/generated`, both committed; CI fails if either is stale.
- **Database** — none. No schema or migration changes.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [ ] `(integration)` `POST /characters/snapshot` returns the use case's `seen`, `inserted` and
      `deduplicated` counts
- [ ] `(integration)` an unset or expired `BAIAK_TOKEN` returns 401 and any other game-API failure
      returns 502, both shaped by the global exception filter — no custom error type
      (non-negotiable 5)
- [ ] `(integration)` a failure part-way through a run leaves no partial rows, because the request's
      single transaction rolls back
- [x] `(unit)` the controller calls the use case once and returns the mapped result, adding no
      behaviour a second caller of the use case would miss
- [x] `(unit)` the response is built by a mapper in `entry-point/http/mapper/`; the DTO declares no
      static factory
- [x] `(integration)` `make codegen` reports no drift after the endpoint lands

## References
- `packages/api/src/entry-point/http/controller/character.controller.ts` — the controller gaining the
  route; `@Get()` `list()` is the only method today.
- `packages/api/src/entry-point/cli/snapshot-characters.cli.ts` — the CLI shell to mirror; its
  comment already states that roadmap 04's hooks call the same use case, so nothing may live in the
  shell that a second caller would miss.
- `packages/api/src/application/write/snapshot-characters.use-case.ts` — the use case, unchanged.
- `packages/api/src/infrastructure/adapter/baiak-game.http.adapter.ts:70-99` — where the missing
  token, the 401 and the generic failure are already turned into `UnauthorizedException` and
  `BadGatewayException`.
- `packages/api/src/entry-point/http/interceptor/transaction.interceptor.ts` — one transaction per
  request, added by doc 17.
- `packages/api/src/entry-point/http/mapper/target-context.mapper.ts` — the mapper pattern to follow.
- `packages/api/src/entry-point/http/filters/global-exception.filter.ts` — 401/502 shaping.
- `wiki/09-api-trpc.md` — auth is a bearer token copied from a browser session by hand, because
  login is Cloudflare Turnstile-gated.
- [docs/gotchas.md](../../gotchas.md) #7 (a nullable `@ApiProperty` states its `type`).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
