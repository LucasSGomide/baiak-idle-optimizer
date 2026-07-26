# tibia-idle

Two things live in this repo:

1. **Game knowledge base** (present today) — `wiki/`, `builds/`, `characters/`, `measurements/`,
   `party.md`, `roadmap.md`, plus the `tibia-idle-build`, `baiak-wiki-scrape` and
   `character-snapshot` skills. Markdown and scripts only, no application code.
2. **The application** (being built) — a NestJS API and a React front-end in a pnpm monorepo.
   Not scaffolded yet; the standards below are binding from the first file.

## Application layout

```
sst.config.ts
packages/
  api/    NestJS + Fastify + Drizzle + Postgres (local, Docker Compose)
  web/    React + Vite + Tanstack Router/Query + Shadcn + Tailwind
```

## Standards — read the relevant one before writing code

| Doc | When |
| --- | --- |
| [docs/architecture-api.md](docs/architecture-api.md) | any file under `packages/api` |
| [docs/architecture-web.md](docs/architecture-web.md) | any file under `packages/web` (**proposal — pending approval**) |
| [docs/naming.md](docs/naming.md) | naming any new file, in either package |
| [docs/gotchas.md](docs/gotchas.md) | build/deploy config, enums, codegen, DI, env vars |

Skills: `/api-feature` scaffolds a back-end slice, `/api-test` writes back-end unit/integration
tests, `/web-feature` scaffolds a front-end feature,
`/roadmap-plan-item` grills an idea into `docs/roadmap/`, `docs/explorations/` or `docs/ditched/`,
`/roadmap-task-breakdown` splits a roadmap item into implementable tasks under `docs/tasks/`,
`/commit` checks work in as small semantic commits.

## Tooling

- Package manager: pnpm workspaces. Lint: **Oxlint**. Format: **Prettier**. No ESLint.
- Tests: Jest-style unit tests colocated with the source; integration tests use
  `@testcontainers/postgresql` against a real Postgres. E2E is Playwright in `packages/web`.
- Deploy: **SST v3**, Lambda entry-point via `@fastify/aws-lambda`. See gotcha #1 — the Lambda
  handler points at the *built* Nest output, never at TypeScript source.

## Non-negotiables

1. Domain objects never import Drizzle schemas — map between them (gotcha #3).
2. A use case never imports another use case (gotcha #4).
3. Every exposed enum has an explicit `enumName` shared across all usages (gotcha #2).
4. Environment variables are read only through the package's `config` module — never `process.env`
   at a call site.
5. No custom error hierarchy — throw the built-in `@nestjs/common` exceptions, from any layer.
6. No `console.*`. Construct `new Logger(X.name)` where it's used and pass context as a structured
   object, never interpolated into the message.
