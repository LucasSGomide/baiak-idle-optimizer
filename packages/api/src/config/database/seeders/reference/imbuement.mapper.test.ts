import type { SourceImbuement, SourceImbuements } from '../reference-source.type';
import { toImbuementValues } from './imbuement.mapper';

function mockSource(rows: SourceImbuement[]): SourceImbuements {
  return {
    tiers: ['basic', 'intricate', 'powerful'],
    tier_costs: [7_500, 60_000, 250_000],
    crit_chance_bonus: 5,
    duration_ms: 86_400_000,
    imbuements: rows,
  };
}

const VAMPIRISM: SourceImbuement = {
  key: 'vampirism',
  name: 'Vampirism',
  cat: 'life leech',
  kind: 'leech-life',
  values: [5, 10, 25],
};

describe('toImbuementValues', () => {
  it('should cross one imbuement with the three tiers', () => {
    expect(toImbuementValues(mockSource([VAMPIRISM]))).toEqual([
      {
        gameKey: 'vampirism:basic',
        gameId: 'vampirism',
        name: 'Vampirism',
        category: 'life leech',
        tier: 'basic',
        effectKey: 'lifeLeech',
        value: 5,
        goldCost: 7_500,
        durationMs: 86_400_000,
        bonusEffectKey: null,
        bonusValue: null,
      },
      {
        gameKey: 'vampirism:intricate',
        gameId: 'vampirism',
        name: 'Vampirism',
        category: 'life leech',
        tier: 'intricate',
        effectKey: 'lifeLeech',
        value: 10,
        goldCost: 60_000,
        durationMs: 86_400_000,
        bonusEffectKey: null,
        bonusValue: null,
      },
      {
        gameKey: 'vampirism:powerful',
        gameId: 'vampirism',
        name: 'Vampirism',
        category: 'life leech',
        tier: 'powerful',
        effectKey: 'lifeLeech',
        value: 25,
        goldCost: 250_000,
        durationMs: 86_400_000,
        bonusEffectKey: null,
        bonusValue: null,
      },
    ]);
  });

  /**
   * `<key>:<tier>` is the same string `toImbuementGameKey` builds from an imbuement observed on a
   * character. The display name is never the key — the game calls Dragon Hide `dragonhide`.
   */
  it('should key on the game key, not on the display name or the category', () => {
    const values = toImbuementValues(
      mockSource([
        {
          key: 'dragonhide',
          name: 'Dragon Hide',
          cat: 'elemental protection fire',
          kind: 'protect',
          element: 'fire',
          values: [3, 8, 15],
        },
      ]),
    );

    expect(values.map((row) => row.gameKey)).toEqual([
      'dragonhide:basic',
      'dragonhide:intricate',
      'dragonhide:powerful',
    ]);
  });

  it.each([
    ['leech-life', undefined, undefined, 'lifeLeech'],
    ['leech-mana', undefined, undefined, 'manaLeech'],
    ['crit', undefined, undefined, 'critDmg'],
    ['speed', undefined, undefined, 'moveSpeed'],
    ['protect', 'ice', undefined, 'absorb_ice'],
    ['elemdmg', 'fire', undefined, 'convert_fire'],
    ['skill', undefined, 'distance', 'distance'],
  ])('should map kind %p to the effect key %p', (kind, element, skill, effectKey) => {
    const values = toImbuementValues(
      mockSource([
        {
          ...VAMPIRISM,
          kind,
          values: [1, 2, 3],
          ...(element === undefined ? {} : { element }),
          ...(skill === undefined ? {} : { skill }),
        },
      ]),
    );

    expect(values.map((row) => row.effectKey)).toEqual([effectKey, effectKey, effectKey]);
  });

  it('should fail loudly on a kind the bundle added rather than seeding a wrong effect', () => {
    expect(() => toImbuementValues(mockSource([{ ...VAMPIRISM, kind: 'telepathy' }]))).toThrow(
      'telepathy',
    );
  });

  it('should give a crit imbuement the flat crit-chance bonus at every tier', () => {
    const values = toImbuementValues(
      mockSource([
        { key: 'strike', name: 'Strike', cat: 'critical hit', kind: 'crit', values: [5, 15, 40] },
      ]),
    );

    expect(values.map((row) => row.bonusEffectKey)).toEqual([
      'critChance',
      'critChance',
      'critChance',
    ]);
    expect(values.map((row) => row.bonusValue)).toEqual([5, 5, 5]);
    // The per-tier crit damage still moves; only the chance is flat.
    expect(values.map((row) => row.value)).toEqual([5, 15, 40]);
  });

  it('should never normalise the category — the item.imb_cats join is on the raw string', () => {
    const values = toImbuementValues(
      mockSource([
        {
          key: 'epiphany',
          name: 'Epiphany',
          cat: 'skillboost magic level',
          kind: 'skill',
          skill: 'magic',
          values: [1, 2, 4],
        },
      ]),
    );

    expect(values[0]?.category).toBe('skillboost magic level');
  });

  /**
   * Protection sources stack multiplicatively (`docs/knowledge-base/wiki/01-tiers-raridade.md`), so the mapper stores
   * the imbuement's own percentage and combines nothing.
   */
  it('should store an absorb percentage as itself', () => {
    const values = toImbuementValues(
      mockSource([
        {
          key: 'quarascale',
          name: 'Quara Scale',
          cat: 'elemental protection ice',
          kind: 'protect',
          element: 'ice',
          values: [3, 8, 15],
        },
      ]),
    );

    expect(values.map((row) => row.value)).toEqual([3, 8, 15]);
  });
});
