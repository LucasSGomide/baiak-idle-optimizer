# General testing reference

Applies to every test in `packages/api`, unit and integration alike.

## File placement and naming

Tests sit **next to** the file they test and repeat its full name (`docs/naming.md`):

```
application/write/create-character.use-case.ts
application/write/create-character.use-case.test.ts

infrastructure/repository/character.drizzle.repository.ts
infrastructure/repository/character.drizzle.repository.integration.test.ts
```

- Unit test → `.test.ts`
- Integration test (real Postgres, real Nest app) → `.integration.test.ts`

There is **no `test/` or `tests/` subfolder in this repo.** Mock factories are colocated too:

```
domain/repository/character.repository.ts
domain/repository/character.repository.mock.ts
```

## `makeSut` factory

Every test file defines a `makeSut` function that builds the system under test and its mocks, and
returns them in a plain object.

```typescript
function makeSut() {
  const { mockCharacterRepository } = mockCharacterRepositoryFactory();

  const mockClock: jest.Mocked<Clock> = {
    now: jest.fn().mockReturnValue(new Date('2026-01-01T00:00:00.000Z')),
  };

  const sut = new SomeClass(mockCharacterRepository, mockClock);

  const mockInput = {
    id: 'a6e1e25a-2cec-4f79-a983-1a3c95b7a533',
    name: 'any-name',
  };

  return { sut, mockCharacterRepository, mockClock, mockInput };
}
```

`makeSut` may take a props parameter for per-test overrides:

```typescript
type MakeSutPropsType = {
  overrides?: Partial<SomeInputType>;
  mockClock?: jest.Mocked<Clock>;
};

function makeSut(props?: MakeSutPropsType) {
  const mockClock: jest.Mocked<Clock> = props?.mockClock ?? {
    now: jest.fn().mockReturnValue(new Date('2026-01-01T00:00:00.000Z')),
  };

  // ...

  const mockInput = {
    id: 'a6e1e25a-2cec-4f79-a983-1a3c95b7a533',
    name: 'any-name',
    ...props?.overrides,
  };

  return { sut, mockClock, mockInput };
}
```

Rules:

- The returned object always includes at least `sut`.
- All mocks are created **inside** `makeSut` — never at module scope.
- Prefer `jest.Mocked<SomeType>` for typed mocks. `as unknown as SomeType` only when the type is
  genuinely too complex to satisfy.
- Each test destructures only what it needs.

## Mock factories

Any mock shared by more than one test file lives in its own `.mock.ts`, colocated with the thing it
mocks.

**Naming:**

- File: `{name}.{suffix}.mock.ts` — `character.repository.mock.ts`, `character.aggregate.mock.ts`
- Function: `mock{Name}{Suffix}Factory` — `mockCharacterRepositoryFactory`
- Always returns a plain object: `return { mockCharacterRepository }` — never the value directly.

```typescript
// domain/repository/character.repository.mock.ts

export function mockCharacterRepositoryFactory() {
  const mockCharacterRepository: jest.Mocked<CharacterRepository> = {
    findById: jest.fn(),
    save: jest.fn().mockResolvedValue(undefined),
  };
  return { mockCharacterRepository };
}
```

Integration-only seed helpers use `.integration.mock.ts` so they can never be pulled into a unit
test:

| Scenario | File | Example |
| --- | --- | --- |
| Shared unit mock | `{name}.{suffix}.mock.ts` | `character.repository.mock.ts` |
| Integration seed helper | `{name}.{suffix}.integration.mock.ts` | `character.repository.integration.mock.ts` |

### Search before you write one

Before writing an inline mock object or reaching for `as unknown as`, **grep `packages/api/src` for
an existing `*.mock.ts`** for that type. This covers repositories, DAOs, aggregates, entities, value
objects — everything.

```typescript
// ✅ reuse the typed factory
import { mockCharacterRepositoryFactory } from '../../domain/repository/character.repository.mock';

function makeSut() {
  const { mockCharacterRepository } = mockCharacterRepositoryFactory();
}
```

```typescript
// ❌ ad-hoc untyped mock that drifts from the interface
const mockCharacterRepository = { save: jest.fn(), findById: jest.fn() };
```

If no factory exists for a dependency you need, **create the `.mock.ts` first**, then write the
test. Don't wait for a second consumer.

## Mock value conventions

| Type | Pattern | Example |
| --- | --- | --- |
| String | `'any-{attribute-name}'` | `'any-name'`, `'any-world'` |
| UUID | a real, fixed UUID v4 | `'a6e1e25a-2cec-4f79-a983-1a3c95b7a533'` |
| Number | realistic value | `8`, `1250` |
| Enum | the actual enum member | `Vocation.KNIGHT` |
| Boolean | contextually appropriate | `true` |
| Date | fixed ISO instant | `new Date('2026-01-01T00:00:00.000Z')` |

Fixed UUIDs for anything a test asserts on; `randomUUID()` only for transient objects whose id is
irrelevant.

## Test file structure

```typescript
describe('CreateCharacterUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should persist the character when the name is available', async () => {
      const { sut, mockCharacterRepository } = makeSut();
      // arrange
      // act
      // assert
    });
  });
});
```

- Top-level `describe` is the class name; nested `describe` is the method or behaviour group.
- `it` reads `'should {expected behaviour} [when {condition}]'`.
- `jest.clearAllMocks()` in a top-level `beforeEach`.

## Test isolation

Every test is independent — no shared mutable state.

- Call `makeSut()` inside each test (or in `beforeEach`), never once at `describe` scope.
- Never share a `sut` or mock instance across `it` blocks.

The single exception is **read-only integration suites**, where the dataset is seeded once in
`beforeAll` — see the Integration reference.

## Quality over quantity

A test earns its place only if it exercises a **behaviorally distinct branch** — a different code
path, different collaborator calls, or a different observable result.

Do **not** add a separate test for:

- An enum member or status that reaches the same branch with the same result.
- Values owned by a collaborator (a mapper's output fields, a repository's internals) — assert on
  the boundary between the unit and its collaborator, not inside the collaborator.
- Permutations of valid input that all take the same path.

One representative case per branch. Fewer high-signal tests beat many low-signal ones.

## Mock assertion completeness

Every mock interaction is fully specified — what fired, and what didn't.

```typescript
expect(mockCharacterRepository.save).toHaveBeenCalledTimes(1);
expect(mockCharacterRepository.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'any-name' }));
```

```typescript
expect(mockCharacterRepository.save).not.toHaveBeenCalled();
```

Never leave a mock's call count or arguments unasserted.

> **Exception:** does not apply to integration tests or domain object tests — those assert on real
> state, not on calls.

## Static method spies

Use `jest.spyOn` with `.mockImplementation()`, and always `mockRestore()`:

```typescript
it('should build the aggregate from the row', () => {
  const { sut } = makeSut();

  const spy = jest.spyOn(Character, 'restore').mockImplementation(() => mockCharacter);

  sut.toDomain(mockRow);

  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ id: mockRow.id }));

  spy.mockRestore();
});
```

Never set up a spy at module scope or in `beforeEach` without a matching
`afterEach(() => spy.mockRestore())` — it leaks into other files.

## Private methods and abstract classes

```typescript
// @ts-expect-error - accessing private method
const result = sut.somePrivateMethod('any-input');
```

```typescript
// @ts-expect-error - instantiating abstract class
const sut = new SomeAbstractClass(mockDependency);
```

Prefer testing through the public surface; reach for these only when the private logic is
genuinely non-trivial and unreachable otherwise.
