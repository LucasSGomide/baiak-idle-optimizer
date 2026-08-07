# tibia-idle

Two things live in this repo:

1. **Game knowledge base** (present today) — `docs/knowledge-base/`: its `wiki/`, `builds/`,
   `party.md` and `stat-weights.md`, plus the `tibia-idle-build` and `baiak-wiki-scrape` skills.
   Markdown only, plus the capture userscript in `tools/socket-capture/` and its Node self-test — no
   application code.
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
| [docs/architecture-web.md](docs/architecture-web.md) | any file under `packages/web` |
| [docs/design.md](docs/design.md) | any file under `packages/web` that renders UI |
| [docs/naming.md](docs/naming.md) | naming any new file, in either package |
| [docs/gotchas.md](docs/gotchas.md) | build/deploy config, enums, codegen, DI, env vars, CORS |

Skills: `/api-feature` scaffolds a back-end slice, `/api-test` writes back-end unit/integration
tests, `/web-feature` scaffolds a front-end feature,
`/roadmap-plan-item` grills an idea into `docs/roadmap/`, `docs/explorations/` or `docs/ditched/`,
`/roadmap-task-breakdown` splits a roadmap item into implementable tasks under `docs/tasks/`,
`/roadmap-task-review` audits an existing breakdown for gaps and fixes them in place,
`/roadmap-sync` recomputes every derived status and table under `docs/` and retires finished
breakdowns,
`/branch` opens a working branch for an item and fast-forwards it into `main` when it is done,
`/commit` checks work in as small semantic commits.

## Tooling

- Package manager: pnpm workspaces. Lint: **Oxlint**. Format: **Prettier**. No ESLint.
- Tests: colocated with the source, Jest-style. `packages/api` runs Jest (integration via
  `@testcontainers/postgresql` against a real Postgres); `packages/web` runs Vitest + jsdom, with
  its integration tier on MSW. Playwright E2E in `packages/web/e2e` is not scaffolded yet.
- The web API client is **generated**: `make codegen` re-emits `packages/api/openapi.json` and
  regenerates `packages/web/src/api/generated`. Both are committed and `make codegen-check`, part
  of `make check`, fails if they are stale.
- Deploy: **SST v3**, Lambda entry-point via `@fastify/aws-lambda`. See gotcha #1 — the Lambda
  handler points at the *built* Nest output, never at TypeScript source.

## Quality gate

`make check` is the gate, and it is run by hand. There is no pipeline: a lefthook pre-commit hook
runs the fast subset locally (`pnpm install` wires it, `--no-verify` bypasses it), and nothing else
runs on its own.

| Command | Runs |
| --- | --- |
| `make check-fast` | format, lint, typecheck, both packages' fast tests, the capture userscript's self-test, the roadmap freshness check — no Docker |
| `make check` | the above + both builds + codegen drift check + API integration tests |
| `make api-lint-fix`, `make web-lint-fix`, `make api-format` | clear what the gate reports |

`make roadmap-sync` is what clears a `roadmap-check` failure. Nothing under `docs/` that looks like
a table is hand-written: statuses come from task checkboxes, ordering comes from dependencies, and
`scripts/roadmap_sync.py` writes both. Hand-patching a row is drift the gate will catch.

Two things that look redundant and are not:

- **`make api-build` is not a typecheck.** `tsconfig.build.json` excludes every `*.test.ts`,
  `*.mock.ts` and `*.harness.ts`, and drops the `jest` types so a stray `describe()` in production
  source fails the build. `make api-typecheck` is what covers test files.
- **The dependency rule is enforced by oxlint, not by convention.** `packages/api/.oxlintrc.json`
  encodes non-negotiables 1, 2, 4 and 6 as `no-restricted-imports` / `no-restricted-properties`
  overrides per layer; `packages/web/.oxlintrc.json` does the same for cross-feature imports and
  the generated client. A violation names its gotcha in the error message. The fix is moving the
  code, never adding an override.

## The local database holds irreplaceable data

`make db-reset` drops the Postgres volume. **Never run it, and never run the `docker compose down
-v` underneath it** — both are denied in `.claude/settings.json`, along with `make db-restore`, and
a deny rule is not something to route around with a longer command line.

The local database is the only copy of things nothing can regenerate: `character_snapshot` rows are
point-in-time pulls from the game API, and the capture→snapshot links, filter presets, run pairs and
stat calibrations all hang off them. `.captures/` keeps every loaded recording's raw NDJSON,
content-addressed and outside the Docker volume, but it is **not** a backup — there is no re-load
command, capture names are supplied at load time and not stored in the file, and files whose capture
was deleted are still on disk, so a bulk re-load resurrects them.

| Command | Runs |
| --- | --- |
| `make db-migrate` | applies the committed migrations **in place**. This is how a schema change reaches the local database — a reset never is |
| `make db-dump` | gzipped `pg_dump` into the gitignored `.dumps/`. Take one before anything that rewrites data: an unfamiliar migration, a seeder change, a bulk delete |
| `make db-restore file=<path>` | replays a dump, overwriting what is there. The user's call, never an agent's |

The dump is taken with `--clean --if-exists`, so restoring replays over a **live** database. Neither
half of this ever wants the volume dropped.

## Non-negotiables

1. Domain objects never import Drizzle schemas — map between them (gotcha #3).
2. A use case never imports another use case (gotcha #4).
3. Every exposed enum has an explicit `enumName` shared across all usages (gotcha #2).
4. Environment variables are read only through the package's `config` module — never `process.env`
   at a call site.
5. No custom error hierarchy — throw the built-in `@nestjs/common` exceptions, from any layer.
6. No `console.*`. Construct `new Logger(X.name)` where it's used and pass context as a structured
   object, never interpolated into the message.
7. Repositories speak only domain objects and `save()` is an upsert; bespoke shapes come from a DAO,
   which is read-only.
8. The file-suffix list in [docs/naming.md](docs/naming.md) is **closed**. Adding one is a decision
   to be agreed, not a judgement call.
9. The front-end is dumb: formatting and trivial reduces only. Rule-shaped calculation belongs to the
   API, or gets flagged and agreed before it's written in `packages/web`.
