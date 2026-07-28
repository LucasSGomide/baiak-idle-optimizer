# Back-end architecture — `packages/api`

Stack: NestJS (Fastify adapter), Drizzle ORM, local Postgres via Docker Compose, class-validator + class-transformer,
`@nestjs/swagger`, SST v3 for deploy, `@testcontainers/postgresql` for integration tests.

## Layout

```
src/
  application/
    read/                 query use cases      → depend on DAO interfaces
    write/                command use cases    → depend on repository interfaces
    dao/                  DAO interfaces (read contracts)
  config/
    database/
      migrations/         drizzle migrations (generated, committed)
      schemas/            drizzle table schemas
      seeders/
    modules/              NestJS modules (wiring / providers)
  domain/
    aggregate/
    entity/
    value-object/
    repository/           repository interfaces (write contracts)
  entry-point/
    http/
      controller/
      decorator/           composite @ApiProperty / enum decorators
      dto/
      guards/
      filters/
    lambda/               @fastify/aws-lambda handler
    cli/
  infrastructure/
    dao/                  concrete DAOs (Drizzle)
    repository/           concrete repositories (Drizzle)
```

## Dependency rule

```
entry-point ─┐
             ├─→ application ─→ domain
infrastructure ┘                  ↑
                       (infrastructure also implements domain/ + application/ interfaces)
```

- `domain/` imports nothing from other layers. No Nest decorators, no Drizzle, no DTOs.
- `application/` imports `domain/` only. No Nest decorators, no Drizzle, no DTOs.
- **One deliberate exception, both layers:** the exception classes from `@nestjs/common`
  (`NotFoundException`, `ConflictException`, …) may be imported and thrown anywhere. See
  [Errors](#errors) — this is a chosen trade, not an oversight.
- `entry-point/` and `infrastructure/` are the only layers that know about frameworks.
- `config/modules/` binds interfaces to implementations. Each interface declares its own DI token as
  a `Symbol` constant **in the same file as the interface**, named in `SCREAMING_SNAKE_CASE`:

  ```ts
  // domain/repository/character.repository.ts
  export const CHARACTER_REPOSITORY = Symbol('CharacterRepository');
  export interface CharacterRepository { … }
  ```

  The token cannot be imported without the contract being visible at the same import site.

### How the rule is enforced

The dependency rule is not a convention — `packages/api/.oxlintrc.json` encodes it as per-layer
`no-restricted-imports` overrides, and every violation names its gotcha in the error message:

| Layer | May not import |
| --- | --- |
| `domain/**` | Drizzle, `pg`, `config/database/**`, any other layer, any `@nestjs/*` except `@nestjs/common` |
| `application/**` | Drizzle, `pg`, `config/database/**`, `entry-point/**`, `infrastructure/**`, another use case |
| `infrastructure/**` | `entry-point/**` |

`process.env` is a `no-restricted-properties` error everywhere except `config/environment.config.ts`
(gotcha #6). Test, mock and harness files opt out of both — they legitimately reach across layers.

The one rule oxlint cannot express is gotcha #3's *mapping* requirement, which is why
`domain/persistence-isolation.architecture.test.ts` exists alongside it.

`make check` runs this plus format, typecheck, build and both test suites; CI runs the same target.

## Write path (commands)

1. Controller receives a **DTO** (`class-validator` decorators + `@ApiProperty`).
2. Controller maps DTO → use case input and calls **one** use case.
3. Use case loads an aggregate through a `domain/repository` interface, invokes domain behaviour,
   persists through the same interface. All invariants live in the aggregate, not the use case.
4. Use case returns a primitive/plain result. Controller maps it to a response DTO.

Rules:
- One use case per file, one public method (`execute`).
- **Never import a use case from another use case.** If two commands must run together, that is a
  new pattern (domain event, orchestrator/saga) and must be agreed before being introduced.
- Aggregates are the only transaction boundary. Repositories persist whole aggregates. A command
  that must persist a second aggregate is the same "new pattern to be agreed first" case as above.
- Validation that needs a database read (uniqueness, existence of a referenced row) does not belong
  in the aggregate — it cannot be decided from the aggregate's own state. Extract it into an
  `@Injectable()` validator class in `application/write/`, injected into the use case:
  `character-name-available.validator.ts`. The use case stays one public method; the validator is
  independently testable and reusable across commands.

## Read path (queries)

Queries bypass the domain entirely: `application/read` use cases depend on `application/dao`
interfaces, and `infrastructure/dao` implements them with Drizzle queries returning read models
shaped for the response. Do not load aggregates to serve a read.

## The repository / DAO standard

The two sides of persistence answer to opposite rules, and both are enforced by
`domain/persistence-isolation.architecture.test.ts`:

- **A repository is the write side, and its whole API is the aggregate.** A
  `domain/repository/*.repository.ts` method takes aggregates and value objects — never a surrogate
  id — and never returns a `*ReadModel`. `save(capture)` and `findBySha256(): Capture | undefined`,
  not `saveCombatEvents(captureId, rows)`. Resolving what the aggregate carries onto rows
  (`huntGameKey` → a `hunt` row, a vocation → a `character` row) is the repository's and its
  mapper's job, driven by what the aggregate carries.
- **A DAO is the read side, and it owes no aggregate.** An `application/dao/*.dao.ts` method returns
  `*ReadModel` shapes only, never an aggregate or an entity. Surrogate ids are legal *inputs* —
  `getReport(captureId)` is exactly what the read side is for.

A row-writer keyed by a parent id (`saveX(parentId, rows)`) is the shape this rule exists to stop:
it forces the caller to carry the ids and row shapes the aggregate should own. The fix for a failure
is always moving the method, never adding an exemption.

## Errors

There is **no custom error base class and no shared error package.** Throw the built-in
`@nestjs/common` HTTP exceptions, from any layer including `domain/`.

```ts
// domain/aggregate/character.aggregate.ts
if (this.level < requirement) {
  throw new BadRequestException('Character level too low for this equipment');
}
```

Why this over the usual `ApiError` + `ErrorTypeEnum` + custom filter stack: one API, one HTTP
entry-point, and the built-ins already carry the status code and serialise correctly. A parallel
error hierarchy would exist only to be mapped back onto the one it replaced.

What it costs, stated so nobody rediscovers it:

- HTTP status codes are now baked into domain rules. A future CLI or Lambda-event entry-point
  inherits vocabulary it has no use for.
- The front-end discriminates on **status code plus message**, not on a stable `type` field. If a
  screen ever needs targeted per-error feedback, that is the moment to revisit this decision — not a
  reason to hand-roll a `type` field onto one endpoint.

Rules that still hold:

- A `GlobalExceptionFilter` in `entry-point/http/filters/` catches everything that is *not* an
  `HttpException`, logs it with the stack, and returns a bare `500`. Internal details never reach a
  response body.
- `infrastructure/` never throws domain-meaningful errors. Catch the Drizzle/driver exception, log
  it with the query context, rethrow as `InternalServerErrorException`. A unique-constraint violation
  surfacing as a `409` is the *use case's* decision, made from a prior read — not the repository's.
- Every controller route declares its error responses with `@ApiResponse`, so the generated Orval
  client knows the shape.

## Logging

Nest's `Logger` is **constructed where it is used** — not injected, and not abstracted behind a port:

```ts
private readonly logger = new Logger(CreateCharacterUseCase.name);
```

Injection buys testability we do not need (a logger call is not an assertion) at the cost of a
constructor parameter in every class. Same reasoning as the errors section: skip the indirection
until something demands it.

Hard rules:

- **`console.log` / `console.error` are banned.** Oxlint enforces it.
- Context is always a **structured object**, never interpolated into the message. The message is a
  constant string; the variables are data.

  ```ts
  // ✅
  this.logger.error('Failed to persist character', { characterId, error });
  // ❌
  this.logger.error(`Failed to persist character ${characterId}: ${error.message}`);
  ```

- Log at **boundaries only** — request in/out, external calls, persistence failures, fallback paths.
  Never inside a loop (log one summary after), never in getters or trivial mappers.
- Never log credentials, tokens or session data.
- Levels: `debug` local-only diagnostics, `info` completion of meaningful work, `warn` handled-but-
  unexpected, `error` operation failed (always pass the error object so the stack survives).

**Known gap:** a per-class `new Logger()` has no request scope, so lines from one request are not
correlated by a `requestId`. When CloudWatch grepping gets painful, the fix is an `AsyncLocalStorage`
store populated in a Fastify `onRequest` hook and read by a small logger factory — not a `LoggerPort`
threaded through the domain.

## Persistence

- Drizzle schemas in `config/database/schemas/` are **infrastructure**. Domain entities are separate
  classes; repositories/DAOs do the mapping both ways (see gotcha #3).
- Migrations are generated by Drizzle and committed. Never edit an applied migration.

## Testing

- **Unit** — domain objects and use cases. No database.
  - Domain objects are built through their own static factory, with **no mocks at all**.
  - Use cases are built through `Test.createTestingModule`, with typed mocks (`jest.Mocked`) bound
    to the real DI tokens — so the test also proves the wiring. Mock factories live in colocated
    `.mock.ts` files.
- **Integration** — anything in `infrastructure/` and the migrations, against a real Postgres via
  `@testcontainers/postgresql`. Run migrations, seed with `config/database/seeders`, assert on real
  rows. File suffix `.integration.test.ts`. All integration tests share one container per Jest
  worker via `config/database/integration-test.harness.ts`.
- Controllers are covered by integration tests through the Nest app, not by unit tests with mocks.

The `/api-test` skill is the full standard: `makeSut` factories, mock naming and placement, the
read/write split, and the harness contract.

## OpenAPI

Every controller route declares response types, status codes and error responses; every DTO property
has `@ApiProperty`. Enums always pass `enumName` (gotcha #2) — the generated Orval client in
`packages/web` depends on it.

Because gotcha #2 is violated by copy-paste more than by ignorance, **every exposed enum is wrapped
once** in `entry-point/http/decorator/api-enums.decorator.ts` and DTOs use the wrapper, never a raw
`@ApiProperty({ enum })`:

```ts
export const ApiVocationProperty = () =>
  applyDecorators(
    ApiProperty({ enum: Vocation, enumName: 'Vocation' }),
    IsEnum(Vocation),
  );
```

The same applies to any `@ApiProperty` + `class-validator` pairing repeated across more than one DTO
— define the composite in `entry-point/http/decorator/api-properties.decorator.ts` instead.
