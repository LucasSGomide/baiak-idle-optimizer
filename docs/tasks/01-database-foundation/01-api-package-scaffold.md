# 01 — API package scaffold, config module and error/logging baseline

**Roadmap:** [01](../../roadmap/01-database-foundation.md) · **Scope:** back-end · **Depends on:** —

## Context
- Nothing in the repo is application code yet. This slice creates `packages/api` with the layer
  folders, the `config` module that owns `DATABASE_URL`, and the error/logging baseline the
  non-negotiables require, so every later slice has somewhere to land.

## Technical details
- **Back-end** — scaffold `packages/api` per `docs/architecture-api.md`: `domain/`, `application/`
  (`read/`, `write/`), `entry-point/http/` (`controller/`, `decorator/`, `dto/`, `guards/`,
  `filters/`), `infrastructure/` (`repository/`, `dao/`), `config/`.
- **Back-end** — NestJS + Fastify. pnpm workspace member; Oxlint + Prettier wired, no ESLint.
- **Back-end** — `config` module reads `DATABASE_URL`; no `process.env` at any call site.
- **Back-end** — `GlobalExceptionFilter` in `entry-point/http/filters/`: catches everything that is
  *not* an `HttpException`, logs it with the stack, returns a bare `500`. Internal details never
  reach a response body.
- **Back-end** — no custom error hierarchy; the built-in `@nestjs/common` exceptions are thrown from
  any layer including `domain/`. Logger is constructed inline (`new Logger(X.name)`), never
  injected, never behind a port; context is a structured object, never interpolated.
- **Back-end** — `console.*` banned and enforced by an Oxlint rule in this slice, not later.
- **Back-end** — no barrel files (`index.ts`); no `test/` subfolder — tests sit beside their source.
- **Dependencies** — `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-fastify`, `@nestjs/config`,
  `jest`, `oxlint`, `prettier`.
- **Deferred here on purpose** — no SST config, no Lambda handler, no Drizzle. Gotcha #1 (build Nest
  before SST) applies when deployment is added, not now.

## Acceptance criteria
- [x] `(unit)` the config module exposes `DATABASE_URL` and throws on boot when it is unset
- [x] `(unit)` `GlobalExceptionFilter` maps a non-`HttpException` to a `500` whose body carries no
      stack, message or internal detail from the thrown error
- [x] `(unit)` `GlobalExceptionFilter` lets an `HttpException` through with its own status and body
- [x] `(manual)` `pnpm --filter api lint` fails on a file containing `console.log`
- [x] `(manual)` `pnpm --filter api build` and `pnpm --filter api test` both pass on the empty scaffold

## References
- `docs/architecture-api.md` — folder layout, Errors, Logging.
- `docs/naming.md` — file suffixes, no barrels, no `test/` folder.
- `docs/gotchas.md` #1 (build Nest before SST — not exercised yet), #6 (typed config module from day
  one).
- `CLAUDE.md` non-negotiables #4 (no `process.env` at call sites), #5 (built-in Nest exceptions),
  #6 (no `console.*`, inline `Logger` with structured context).

## Implement with
`/api-feature`
