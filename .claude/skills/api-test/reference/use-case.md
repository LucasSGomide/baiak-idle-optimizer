# Use case testing reference

Covers `application/write/*.use-case.ts` (commands) and `application/read/*.use-case.ts` (queries).
These are unit tests: no database, no HTTP. All rules from [General](./general.md) apply on top of
what follows.

## Build the SUT through `Test.createTestingModule`

Always construct the use case via the Nest testing module rather than `new UseCase(...)`. The test
then also proves the DI token and `@Inject` decorators are correct — which is the failure mode that
otherwise only shows up at runtime.

```typescript
async function makeSut() {
  const { mockCharacterRepository } = mockCharacterRepositoryFactory();

  const module = await Test.createTestingModule({
    providers: [
      CreateCharacterUseCase,
      { provide: CHARACTER_REPOSITORY, useValue: mockCharacterRepository },
    ],
  }).compile();

  const sut = module.get(CreateCharacterUseCase);

  const mockInput: CreateCharacterInputType = {
    name: 'any-name',
    vocation: Vocation.KNIGHT,
  };

  return { sut, mockCharacterRepository, mockInput };
}
```

`makeSut` is `async` because `compile()` is. Provide the **real token** the use case injects — never
the class itself as a stand-in for the interface token.

- Write use cases get `domain/repository` mocks.
- Read use cases get `application/dao` mocks. A read use case that touches a repository is an
  architecture bug, not a test problem — flag it (`docs/architecture-api.md`, read path).

## Overriding input

`mockInput` is built inside `makeSut` with sensible defaults. Tests that need different values pass
overrides through the props parameter — never build a second input object in the test body.

```typescript
type MakeSutPropsType = {
  inputOverrides?: Partial<CreateCharacterInputType>;
  mockCharacterRepository?: jest.Mocked<CharacterRepository>;
};

async function makeSut(props?: MakeSutPropsType) {
  // ... providers ...

  const mockInput: CreateCharacterInputType = {
    name: 'any-name',
    vocation: Vocation.KNIGHT,
    ...props?.inputOverrides,
  };

  return { sut, mockCharacterRepository, mockInput };
}

it('should throw when the name is already taken', async () => {
  const { sut, mockInput, mockCharacterRepository } = await makeSut();
  mockCharacterRepository.findByName.mockResolvedValue(mockCharacter);

  await expect(sut.execute(mockInput)).rejects.toThrow(CharacterNameTakenError);

  expect(mockCharacterRepository.save).not.toHaveBeenCalled();
});
```

## What to assert

The use case is a coordinator. Test **its** decisions, not the aggregate's:

- Which collaborator methods fired, with which arguments, and which did **not** fire.
- The shape of the returned primitive/plain result.
- The error thrown when a precondition fails.

Do **not** re-assert invariants that live in the aggregate — those belong in the domain object test
([Domain objects](./domain-objects.md)). If the use case is the only place asserting an invariant,
the invariant is in the wrong layer.

A branch worth a test usually looks like: *aggregate not found*, *precondition rejected*, *happy
path persists*, *idempotent no-op*. Rarely more.

## Gotchas

- A use case must never import another use case (gotcha #4). If a test needs to mock a sibling use
  case, stop and raise it — the design is wrong.
- Use fake timers (`jest.useFakeTimers().setSystemTime(...)`) only when the use case itself reads
  the clock. If time comes from an injected clock, mock the clock instead — it's cleaner.
