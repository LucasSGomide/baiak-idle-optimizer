# Domain object testing reference

Covers `domain/aggregate/*.aggregate.ts`, `domain/entity/*.entity.ts` and
`domain/value-object/*.vo.ts`. All rules from [General](./general.md) apply on top of what follows.

Domain objects import nothing from other layers, so their tests import nothing either: **no mocks,
no Nest, no Drizzle, no testing module.** If a domain test needs a mock, the domain object has a
dependency it shouldn't have — raise it instead of mocking around it.

## Placement

```
domain/aggregate/character.aggregate.ts
domain/aggregate/character.aggregate.test.ts
domain/aggregate/character.aggregate.mock.ts       ← only if reused elsewhere
```

## Aggregate mock factory

When other suites need a ready-made instance, export it from a colocated `.mock.ts` with optional
overrides.

```typescript
// domain/aggregate/character.aggregate.mock.ts

const defaultProps: CharacterPropsType = {
  id: 'a6e1e25a-2cec-4f79-a983-1a3c95b7a533',
  name: 'any-name',
  vocation: Vocation.KNIGHT,
  level: 8,
};

export function mockCharacterAggregateFactory(
  overrides?: Partial<CharacterPropsType>,
): { mockCharacter: Character } {
  return { mockCharacter: Character.create({ ...defaultProps, ...overrides }) };
}
```

## `makeSut`

The `sut` is the domain object itself, built through its static factory.

```typescript
function makeSut(props?: { overrides?: Partial<CharacterPropsType> }) {
  const mockProps: CharacterPropsType = {
    id: 'a6e1e25a-2cec-4f79-a983-1a3c95b7a533',
    name: 'any-name',
    vocation: Vocation.KNIGHT,
    level: 8,
    ...props?.overrides,
  };

  const sut = Character.create(mockProps);

  return { sut, mockProps };
}
```

## Suite shape

```typescript
describe('Character', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should build an instance with the given properties', () => {
      const { sut, mockProps } = makeSut();

      expect(sut.name).toBe(mockProps.name);
      expect(sut.level).toBe(mockProps.level);
    });

    it('should throw when the name is empty', () => {
      expect(() => makeSut({ overrides: { name: '' } })).toThrow(InvalidCharacterNameError);
    });
  });

  describe('levelUp', () => {
    it('should increase the level by one', () => {
      const { sut } = makeSut();

      sut.levelUp();

      expect(sut.level).toBe(9);
    });

    it('should throw when the character is already at max level', () => {
      const { sut } = makeSut({ overrides: { level: MAX_LEVEL } });

      expect(() => sut.levelUp()).toThrow(MaxLevelReachedError);
    });
  });
});
```

Time-dependent behaviour uses fake timers, reset in `afterEach`:

```typescript
const fakeTime = new Date('2026-01-01T00:00:00.000Z');

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(fakeTime);
});

afterEach(() => {
  jest.useRealTimers();
});
```

Omit fake timers entirely when there is no time-dependent logic.

## Key rules

- Test `create` (or `restore`) first, then each public behaviour method in its own `describe`.
- **Every invariant gets a test.** This is the layer where invariants live — a rule enforced here
  and nowhere else is the whole point of the aggregate.
- Assert on public getters and thrown errors only. Never reach into private fields to check state;
  if the outcome isn't observable publicly, either it doesn't matter or a getter is missing.
- Errors assert the class: `expect(() => ...).toThrow(SpecificError)`. Assert on the message only
  when the message itself carries information the class doesn't.
- Value objects usually need three cases: valid construction, each rejection rule, and equality
  (`equals`) if it exists.
- Mock assertion completeness (General) does not apply here — there are no mocks.
