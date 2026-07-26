import type { SourceItem } from '../reference-source.loader';
import { toItemAttrValues, toItemValues } from './item.mapper';

function makeSut() {
  const mockSource = {
    value: 62_000,
    color: '#a1a1aa',
    abbr: 'MN',
    slot: 'trinket',
    level: 150,
    vocs: ['sorcerer', 'druid'],
    elementalBond: 'energy',
    imb: { slots: 2, cats: ['critical hit', 'elemental damage'] },
    absorb: { energy: 10, fire: -5 },
    skills: { magic: 3 },
    bonus: { lifeLeech: 8, critChance: 5 },
    element: { type: 'death', atk: 37 },
    augments: [{ spell: 'energy wave', kind: 'dmg', value: 6 }],
  } satisfies SourceItem;

  return { sut: toItemValues, mockSource };
}

describe('toItemValues', () => {
  it('should carry the scalar fields and key the item by its display name', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('moonlight nectar', mockSource)).toMatchObject({
      gameKey: 'moonlight nectar',
      value: 62_000,
      color: '#a1a1aa',
      abbr: 'MN',
      slot: 'trinket',
      level: 150,
    });
  });

  it('should split imb into imb_slots and imb_cats', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('any item', mockSource)).toMatchObject({
      imbSlots: 2,
      imbCats: ['critical hit', 'elemental damage'],
    });
  });

  it('should map vocs and elementalBond onto the shared enum values', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('any item', mockSource)).toMatchObject({
      vocs: ['sorcerer', 'druid'],
      elementalBond: 'energy',
    });
  });

  it('should reject a value outside the shared enum instead of inserting garbage', () => {
    const { sut, mockSource } = makeSut();

    expect(() => sut('any item', { ...mockSource, slot: 'backpack' })).toThrow('backpack');
  });

  it('should keep the nested blocks verbatim for the jsonb columns', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('any item', mockSource)).toMatchObject({
      absorb: { energy: 10, fire: -5 },
      skills: { magic: 3 },
      bonus: { lifeLeech: 8, critChance: 5 },
      element: { type: 'death', atk: 37 },
      augments: mockSource.augments,
    });
  });

  it('should leave a sparse item with only its source fields set and no attr rows', () => {
    const { sut } = makeSut();

    const goldCoin = sut('gold coin', { value: 1, color: '#e8c34a', abbr: 'GP' });

    expect(goldCoin).toMatchObject({
      value: 1,
      color: '#e8c34a',
      abbr: 'GP',
      slot: null,
      vocs: null,
      level: null,
      atk: null,
      imbSlots: null,
      imbCats: null,
      absorb: null,
      skills: null,
      bonus: null,
      element: null,
      augments: null,
      attrs: [],
    });
  });
});

describe('toItemAttrValues', () => {
  it('should flatten every numeric leaf into its dotted path', () => {
    const { mockSource } = makeSut();

    expect(toItemAttrValues(mockSource)).toEqual([
      { attrKey: 'absorb.energy', value: 10 },
      { attrKey: 'absorb.fire', value: -5 },
      { attrKey: 'skills.magic', value: 3 },
      { attrKey: 'bonus.lifeLeech', value: 8 },
      { attrKey: 'bonus.critChance', value: 5 },
      { attrKey: 'element.atk', value: 37 },
    ]);
  });

  it('should skip non-numeric leaves — element.type is a label, not a stat', () => {
    const { mockSource } = makeSut();

    const keys = toItemAttrValues(mockSource).map((attr) => attr.attrKey);

    expect(keys).not.toContain('element.type');
  });
});
