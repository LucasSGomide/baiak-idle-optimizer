# 05 — Per-request transaction interceptor

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** back-end · **Depends on:** 03

## Context
- Writes autocommit per statement today, so a handler that throws halfway leaves partial rows.
- A transaction is per request, not per repository call — and no use case, repository signature or
  test should ever mention one.
- The only slice here with real runtime risk.

## Technical details
- **Back-end** — `entry-point/http/interceptor/transaction.interceptor.ts` opens a Drizzle
  transaction, stores it in an `AsyncLocalStorage`, and commits or rolls back when the handler
  settles. Note the folder is `interceptor/`, singular, per the layout.
- **Back-end** — repositories and DAOs resolve their handle from that store instead of the injected
  `db`. Today they take `@Inject(DATABASE) private readonly db: AppDatabase` — see
  `infrastructure/repository/capture.drizzle.repository.ts:88`. The resolution helper returns the
  ambient transaction when one is open and the pool handle when none is, so a call outside a request
  still works.
- **Back-end** — entry-points without a request open their own: `entry-point/cli/*.cli.ts` wraps its
  work in the same helper the interceptor uses. **This is the known, accepted cost** — the CLI is on
  its own, and forgetting the wrapper means autocommit per statement.
- **Back-end** — read-only requests get the same treatment; a transaction that only reads is
  cheap and the alternative is a per-route opt-in nobody will maintain.
- **Back-end** — the interceptor registers globally in `config/modules/`, not per controller.
- **Back-end** — this does **not** license two-aggregate writes. Aggregates remain the consistency
  boundary in the domain sense; the transaction makes one command's write durable as a unit. If a
  handler is tempted to mutate two aggregates because it now can, that is the "new pattern to be
  agreed first" case.
- **Database** — none.

## As built

- The store, `withTransaction` and `resolveHandle` live in `config/modules/database.module.ts`
  beside the `DATABASE` provider. No new suffix was needed, and there is no file whose only job is
  to hold an `AsyncLocalStorage`.
- **Repositories join rather than always opening.** Both already wrapped `save()` in
  `this.db.transaction(...)`; that became `withTransaction(this.db, …)`, which joins the request's
  transaction when there is one and opens its own when there is not. Their private methods keep
  taking `tx: TransactionType` — the diff inside each repository is one line.
- `TransactionType` was duplicated in both repositories; it is now declared once and exported.
- **The seeders needed widening.** `resolveGameSnapshot` and `runSeeders` take a handle as an
  argument rather than resolving it, so wrapping `seed-reference.cli.ts` alone would have left them
  on the pool, outside the transaction. `SeederDatabase` now admits either handle and the CLI passes
  the transaction in — one line in the alias, no seeder changed.
- The interceptor uses `defaultIfEmpty(undefined)`: a handler that completes without emitting would
  otherwise reject `lastValueFrom` and roll back a request that succeeded. There is a unit case
  pinning this.

## Acceptance criteria
- [x] `(integration)` a request that throws after writing to two tables leaves **no** rows in
      either — the rollback proof, and the reason this task exists
- [x] `(integration)` a request that succeeds commits every table it touched, visible from a
      connection outside the request
- [x] `(integration)` two injectables resolving independently in one request get the same
      transaction object, and it is not the pool — "two repositories, one connection" as an
      assertion
- [x] `(integration)` a repository called outside any request — the CLI path — still writes, proving
      the store falls back to the pool handle
- [x] `(integration)` `withTransaction` rolls its whole run back when the work throws partway, and a
      nested call joins the outer transaction instead of opening a second one
- [x] `(unit)` the interceptor commits on a settled observable, rolls back on an error, commits an
      empty completion, and opens exactly one transaction per request
- [x] `(manual)` no use case, repository or DAO method signature mentions a transaction, and no test
      passes one
- [x] `(manual)` `make check` is green, including the full integration tier

## References
- `docs/architecture-api.md` — the Transactions section: per request, `AsyncLocalStorage`, the CLI's
  explicit wrapper, and the aggregate boundary that this does not relax.
- `ARCHITECTURE-HANDOVER.md` §5 and open question 3 — the largest item, and what to do the first
  time a handler wants two-aggregate atomicity.
- `packages/api/src/config/modules/database.module.ts` — where `DATABASE` and `DATABASE_POOL` are
  provided; the resolution helper sits alongside.
- `AsyncLocalStorage`: https://nodejs.org/api/async_context.html
- `docs/gotchas.md` — the DI and env-var entries that apply to a globally registered interceptor.

## Implement with
`/api-feature`
