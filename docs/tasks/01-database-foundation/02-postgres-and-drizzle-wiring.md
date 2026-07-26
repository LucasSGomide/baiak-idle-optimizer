# 02 — Postgres compose, drizzle-kit and the integration test harness

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** 01

## Context
- Every table slice that follows needs a database to migrate against and a way to assert on real
  rows. This slice delivers the local Postgres, the drizzle-kit generate/migrate loop, and the
  shared testcontainers harness — with zero application tables.

## Technical details
- **Infra** — Postgres runs locally via `docker compose` (official `postgres` image, named volume
  for persistence). `DATABASE_URL` points at `localhost`; no managed database provider.
- **Infra** — the compose Postgres version is **pinned** and must match the version the test harness
  boots (`postgres:16-alpine`), so local runs and CI target the same server. Commit
  `docker-compose.yml` before the first migration is generated.
- **Back-end** — Drizzle wired with the `pg` (node-postgres) driver; connection built from the
  `config` module's `DATABASE_URL`, never `process.env`.
- **Back-end** — `drizzle.config.ts` pointing at `src/config/database/schemas/` with migrations
  output to `src/config/database/migrations/`. Migrations are **generated and committed**, never
  applied from TypeScript at runtime.
- **Back-end** — `config/database/integration-test.harness.ts` implementing the `/api-test`
  contract: `IntegrationTestHarness.getInstance()` boots one container per Jest worker and runs
  migrations; `.db` exposes the Drizzle `NodePgDatabase`; `.seedStaticData()` runs
  `config/database/seeders`; `.truncateAll()` truncates every table except the migrations table,
  restarting identities; `.shutdown()` is called by global teardown, not by tests.
- **Back-end** — barrels are banned, so the harness's `schema` object imports every schema module
  explicitly. It starts empty; each later table slice adds its own modules.
- **Seeders** — `config/database/seeders/` structure only, no data. Actual loading is roadmap 02.
- **Dependencies** — `drizzle-orm`, `drizzle-kit`, `pg`, `@testcontainers/postgresql`.

## Acceptance criteria
- [x] `(integration)` `IntegrationTestHarness.getInstance()` returns the same instance across two
      calls in one worker and boots a container only once
- [x] `(integration)` the harness runs the committed migrations on boot — the migrations table
      exists in the fresh container
- [x] `(integration)` `truncateAll()` empties a table populated in the same test and restarts its
      identity sequence
- [x] `(integration)` the Drizzle connection built from the `config` module can execute `SELECT 1`
- [x] `(manual)` `docker compose up -d` starts Postgres on the version pinned in `docker-compose.yml`
      and `drizzle-kit generate` produces a migration file

## References
- `docs/architecture-api.md` — Persistence, Testing.
- `.claude/skills/api-test/references/integration.md` — the harness contract and reference
  implementation; `postgres:16-alpine` pin.
- `docs/naming.md` — `.harness.ts` and `.integration.test.ts` suffixes; no barrels.
- `docs/gotchas.md` #6 (typed config module — `DATABASE_URL` never read as `process.env`).
- Drizzle `drizzle-kit generate` — migrations are generated and committed.

## Implement with
`/api-feature`, tests via `/api-test`
