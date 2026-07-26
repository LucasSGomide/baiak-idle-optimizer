---
name: api-feature
description: Scaffold or extend a back-end slice in packages/api — a use case, controller, DTO, domain object, repository/DAO pair, Drizzle schema or migration. Use when the user asks to add an endpoint, command, query, aggregate, entity, value object, repository, DAO, seeder or migration to the NestJS API, or asks to review back-end code against project standards.
---

# Back-end slice

Read [docs/architecture-api.md](../../../docs/architecture-api.md), [docs/naming.md](../../../docs/naming.md)
and [docs/gotchas.md](../../../docs/gotchas.md) first. This skill is the checklist, those are the rules.

## Decide the path first

**Write (command)?** → aggregate/entity behaviour + `domain/repository` interface +
`application/write` use case + `infrastructure/repository` implementation.

**Read (query)?** → `application/dao` interface + `application/read` use case +
`infrastructure/dao` implementation. No aggregate loading.

Getting this wrong is the most common mistake — a query that loads an aggregate to render a list is
wrong even though it works.

## Build order

1. **Domain** — aggregate/entity/value object. Invariants enforced in constructors and behaviour
   methods; no framework imports; no public setters. Unit test it before anything else exists.
2. **Contract** — the repository interface (`domain/repository/`) or DAO interface
   (`application/dao/`). Name the methods after the intent, not after SQL.
3. **Use case** — one file, one `execute`. Depends only on the interfaces from step 2.
   Never imports another use case (gotcha #4).
4. **Drizzle schema + migration** — `config/database/schemas/`, then generate the migration.
   Never edit an applied migration.
5. **Implementation** — `infrastructure/repository|dao/`, with an explicit mapper between rows and
   domain objects (gotcha #3).
6. **Entry point** — controller + DTOs in `entry-point/http/`. `class-validator` on every input
   field; `@ApiProperty` on every field; `enumName` on every enum (gotcha #2); declared response
   types and status codes.
7. **Wiring** — bind interface tokens to implementations in `config/modules/`.
8. **Tests** — unit for domain + use case; `.integration.test.ts` with `@testcontainers/postgresql`
   for the infrastructure and the controller route. Use `/api-test` — it owns the conventions.

## The quality gate

**Run `make check-fast` before you report the slice as done, and `make check` if you touched
anything under `infrastructure/`, `config/database/` or a controller.** These are not optional and
not a formality — CI runs the same targets, and the pre-commit hook runs a subset.

| Target | Runs | When |
| --- | --- | --- |
| `make check-fast` | format, lint, typecheck, unit tests | after every slice — no Docker needed |
| `make check` | the above + `tsc` build + integration tests | before handing off; needs Docker |
| `make api-lint-fix` / `make api-format` | oxlint `--fix`, then prettier | to clear what the gate reports |

Two failure modes to expect, because they are easy to misread:

- **`no-restricted-imports`** is the dependency rule from `docs/architecture-api.md`, encoded in
  `packages/api/.oxlintrc.json`. The error message names the gotcha. It is never fixed by adding an
  override — it means the code is in the wrong layer.
- **`make api-build` passing does not mean the code typechecks.** `tsconfig.build.json` excludes
  every `*.test.ts`, `*.mock.ts` and `*.harness.ts`. Only `make api-typecheck` covers those.

Report the real output. Never claim a gate passed without having run it.

## Before you call it done

- [ ] Nothing in `domain/` or `application/` imports Nest, Drizzle, or a DTO.
- [ ] Every new file has a purpose suffix from `docs/naming.md`.
- [ ] Every enum crossing the API boundary has a shared `enumName`.
- [ ] No `process.env` outside `config/`.
- [ ] Migration generated and committed; seeder updated if the new table needs baseline data.
- [ ] `make check-fast` is green (or `make check` — see above), with the output shown.
