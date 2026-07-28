---
name: api-test
description: Write or refactor unit and integration tests for back-end code in packages/api — use cases, domain objects (aggregates, entities, value objects), Drizzle repositories and DAOs, controllers and mappers. Use when the user asks to test, cover, or add regression tests for anything under packages/api, even if they don't say "test" or "coverage". Does NOT apply to packages/web.
---

# Back-end tests

Write unit and integration tests covering the important business behaviour, following the
references below. [docs/architecture-api.md](../../../docs/architecture-api.md) and
[docs/naming.md](../../../docs/naming.md) are the rules; this skill is how they apply to tests.

## Scope

Applies to `packages/api/**` only. If the target file is under `packages/web/**` or is `.tsx`,
stop — use `/web-feature` instead.

## Pre-flight

Check whether the request already pins these. Ask in **one** message about only the ones that
aren't obvious from the request:

- **Scope** — a few targeted tests, or full coverage of the file?
- **Extend or rewrite** — only ask if a sibling `*.test.ts` already exists.
- **Specific scenarios** — a bug, task file, or branch the user wants explicitly covered?

Test kind is never a question: the file's suffix decides it (table below). If the request already
answers everything ("add a regression test for the bug I just fixed in X"), skip the questions.

## Workflow

Given one or more target files, work them one at a time, fewest dependencies first, so later files
can reuse the mock factories the earlier ones established.

1. **Pick the reference by suffix.** Always load [General](./references/general.md) first, then:

   | File under test | Kind | Reference |
   | --- | --- | --- |
   | `.use-case.ts` (`application/read`, `application/write`) | unit | [Use cases](./references/use-case.md) |
   | `.aggregate.ts` / `.entity.ts` / `.vo.ts` | unit | [Domain objects](./references/domain-objects.md) |
   | `.repository.ts` / `.dao.ts` / `.adapter.ts` in `infrastructure/` | integration | [Integration](./references/integration.md) |
   | `.controller.ts` | integration | [Integration](./references/integration.md) |
   | `.validator.ts`, `.service.ts`, `.mapper.ts`, guards, filters, interceptors, `.util.ts` | unit | General alone is enough |

   **Everything is tested** — there is no "too thin to test" tier. Interfaces (`domain/repository/`,
   `application/dao/`, `application/port/`) are the only exception: they get a `.mock.ts` factory
   instead of a test (see General).

2. **Plan, then implement.**
   - List every behaviorally distinct branch in the file under test.
   - Write one `it.todo('should …')` stub per branch, inside the right `describe` blocks.
   - Present the stubs and **wait for confirmation** before implementing.
   - Then implement exactly the approved stubs — no extras.

3. **Verify.** Run the file you just wrote, then the gate:

   ```
   pnpm --filter api test <path>              # unit
   pnpm --filter api test:integration <path>  # integration — needs Docker
   make check-fast                            # format, lint, typecheck, unit tests
   ```

   `make api-lint-fix` then `make api-format` clears most of what the gate reports. Fix every error
   before moving to the next file. Report the real output — never claim a suite passes without
   having run it.

   **Typecheck is not optional for tests, and `make api-build` does not cover them.**
   `tsconfig.build.json` excludes every `*.test.ts` and `*.mock.ts`; only `make api-typecheck`
   typechecks what you just wrote.

   Two strict flags shape how test code has to be written:

   - **`noUncheckedIndexedAccess`** — `rows[0]` is `T | undefined`. Use `firstRow(...)` from the
     shared integration setup rather than `!`; it fails with a real message when a query returns
     nothing.
   - **`exactOptionalPropertyTypes`** — a mock cannot pass `{ foo: undefined }` for `foo?: string`.
     Omit the key instead.

## Non-negotiables

1. **Every test file defines `makeSut`.** No mocks or `sut` at module scope (General).
2. **Mocks are colocated, never in a `test/` subfolder** — `character.repository.mock.ts` sits
   beside `character.repository.ts` (naming.md).
3. **Use cases are built through `Test.createTestingModule`**, not `new UseCase(...)` — the test is
   also checking that the DI tokens and `@Inject` decorators are right.
4. **Controllers get no unit tests.** They are covered through the real Nest app in an
   `.integration.test.ts` (architecture-api.md).
5. **Domain objects are tested with zero mocks.** They are built through their own static `create`
   — which is also how they load from the database, so persisted-state cases are just different
   props. If a domain unit test needs a mock, the domain object has a dependency it shouldn't have.
6. **Integration tests share one Postgres setup** — never boot `PostgreSqlContainer` inline in a
   test file (Integration reference).
7. **Expected values are typed code, never a committed JSON blob.** A large expected output lives in
   a `.mock.ts` beside the test; `.fixture.json` is retired.
8. **A test file is not done until `make check-fast` is green.** Lint and typecheck cover test files
   too; a suite that passes but does not typecheck is a failure.

> The `references/` files still describe `integration-test.harness.ts` and a `restore()` factory.
> Both are superseded (`integration-test.setup.ts`, `create()` only) but the code has not moved yet
> — see `ARCHITECTURE-HANDOVER.md`. Follow the code that exists; follow this file for the rules.
