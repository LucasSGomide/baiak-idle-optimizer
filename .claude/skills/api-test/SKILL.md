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
   | `.repository.ts` / `.dao.ts` in `infrastructure/` | integration | [Integration](./references/integration.md) |
   | `.controller.ts` | integration | [Integration](./references/integration.md) |
   | `.mapper.ts`, guards, filters, pure helpers | unit | General alone is enough |

   Interfaces in `domain/repository/` and `application/dao/` are not tested — they get a
   `.mock.ts` factory instead (see General).

2. **Plan, then implement.**
   - List every behaviorally distinct branch in the file under test.
   - Write one `it.todo('should …')` stub per branch, inside the right `describe` blocks.
   - Present the stubs and **wait for confirmation** before implementing.
   - Then implement exactly the approved stubs — no extras.

3. **Verify.** Read `packages/api/package.json` for the actual script names, then run typecheck,
   `oxlint --fix`, `prettier --write`, and the test file itself:

   ```
   pnpm --filter api test <path>
   ```

   Integration tests need Docker running. Fix every reported error before moving to the next file.
   Report the real output — never claim a suite passes without having run it.

## Non-negotiables

1. **Every test file defines `makeSut`.** No mocks or `sut` at module scope (General).
2. **Mocks are colocated, never in a `test/` subfolder** — `character.repository.mock.ts` sits
   beside `character.repository.ts` (naming.md).
3. **Use cases are built through `Test.createTestingModule`**, not `new UseCase(...)` — the test is
   also checking that the DI tokens and `@Inject` decorators are right.
4. **Controllers get no unit tests.** They are covered through the real Nest app in an
   `.integration.test.ts` (architecture-api.md).
5. **Domain objects are tested with zero mocks.** If a domain unit test needs a mock, the domain
   object has a dependency it shouldn't have.
6. **Integration tests share one Postgres harness** — never boot `PostgreSqlContainer` inline in a
   test file (Integration reference).
