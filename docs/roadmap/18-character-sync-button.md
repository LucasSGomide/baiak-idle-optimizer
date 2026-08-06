# 18 — Character sync button

**Depends on:** 03, 16 · **Status:** done · **Estimate:** 2

## Context
- Refreshing character data means leaving the app for a terminal, so the characters screen is
  usually stale while you are looking at it.
- `SnapshotCharactersUseCase` already exists and is already transaction-wrapped per request. What is
  missing is a verb on the wire and a button.

## Technical Details:
- **Back-end** — `POST /characters/snapshot` over `SnapshotCharactersUseCase`, returning the
  `{ seen, inserted, deduplicated }` it already produces.
- **Back-end** — the response DTO gets a mapper under `entry-point/http/mapper/`, not a static
  factory — doc 17 recorded static DTO factories as drift and this must not add a third.
- **Back-end** — nothing moves into the endpoint that the CLI would then miss.
  `snapshot-characters.cli.ts` and the endpoint are two shells over one use case, and roadmap 04's
  capture hooks are a third caller.
- **Back-end** — an expired or missing `BAIAK_TOKEN` surfaces as its own failure, distinct from a
  generic error. `BaiakGameHttpAdapter` already logs both cases separately; the response must carry
  the distinction to the screen.
- **Front-end** — a sync button on `characters.page.tsx` that invalidates the characters query on
  success and shows the returned counts.
- **Front-end** — pending and failure states on the button. Counts render exactly as returned; the
  front-end derives nothing (non-negotiable 9).
- **Front-end** — `make codegen` re-emits `openapi.json` and the web client, both committed; CI
  fails if either is stale.
- **Database** — none. No schema or migration changes.
- **Dependencies** — none.
- **Seeders** — none.

### Technical References:
- `packages/api/src/entry-point/cli/snapshot-characters.cli.ts` — the CLI shell to mirror; its
  comment already states that roadmap 04's hooks call the same use case, so nothing may live in the
  shell that a second caller would miss.
- `packages/api/src/application/write/snapshot-characters.use-case.ts` — the use case, unchanged by
  this item.
- `packages/api/src/infrastructure/adapter/baiak-game.http.adapter.ts` — where the 401 and the
  missing-token cases are already distinguished in logging.
- `packages/api/src/entry-point/http/interceptor/transaction.interceptor.ts` — one transaction per
  request, added by doc 17; it is what makes the endpoint atomic without a `withTransaction` call.
- `packages/api/src/entry-point/http/mapper/target-context.mapper.ts` — the mapper pattern to follow.
- `packages/web/src/features/character/pages/characters.page.tsx` — the screen gaining the button.
- `docs/knowledge-base/wiki/09-api-trpc.md` — auth is a bearer token copied from a browser session by hand, because
  login is Cloudflare Turnstile-gated.
- `docs/gotchas.md` #2 (`enumName`) and #7 (a nullable `@ApiProperty` states its `type`).

## As built
- Both tasks landed on 2026-07-29 and the task folder is deleted; what it knew that the plan did not
  is below.
- **Neither blocker needed new code.** `BaiakGameHttpAdapter` already threw `UnauthorizedException`
  for the missing and the expired token and `BadGatewayException` for everything else, so the
  endpoint only had to not swallow them — the controller re-throws and
  `global-exception.filter.ts` shapes 401 vs 502. Throttling shipped as the disabled-while-pending
  button and nothing more; the game API is still unthrottled server-side.
- The response DTO is built by `entry-point/http/mapper/snapshot-characters.mapper.ts`, so this item
  added no fourth static DTO factory. The two doc 17 flagged (`CaptureResponseDto.from()`,
  `CaptureReportResponseDto.from()`) are untouched and still open.
- The rollback criterion needed the test to override `CHARACTER_SNAPSHOT_REPOSITORY` with a wrapper
  that **delegates to the real repository and then throws** — a pure mock writes no rows, so it
  proves nothing about what `transaction.interceptor.ts` takes back out.
- The controller test module has to wire `APP_INTERCEPTOR` by hand. Production wires it in
  `app.module.ts`, and without it the request has no transaction to roll back.
- **The integration tier caught two bugs in its own fixtures the first time it ran**, both invisible
  to the unit tier because neither touches a real database or a second request:
  - `baiak-game.http.adapter.mock.ts` gave the druid a `d_wisdom` talent, which is not a node in
    `.claude/skills/tibia-idle-build/scripts/nodes.json`. The aggregate rejects an unknown node with
    a 404, so the endpoint 404'd rather than snapshotting. Mock talent keys have to exist in the
    seeded catalog.
  - Mocking `fetch` with `mockResolvedValue(new Response(...))` hands every call the *same*
    `Response`, whose body the first request consumes. The dedupe test's second run died on "Body is
    unusable". `mockImplementation` returning a fresh `Response` per call is the fix.

## Blockers:
- `SnapshotCharactersUseCase` calls the game's tRPC API, which is captcha-gated — `BAIAK_TOKEN` is
  copied from a browser session by hand (`docs/knowledge-base/wiki/09-api-trpc.md`). A button that fails on an expired
  token has to say *that*, not "request failed", or the screen sends you to the logs to find out
  something the adapter already knew.
- Snapshotting hits a third-party API on a button press, so the button is a rate limit someone can
  hold down. Nothing in `baiak-game.http.adapter.ts` throttles today.
