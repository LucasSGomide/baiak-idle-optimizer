import { ELEMENT_VALUES } from '../../schemas/enums.schema';
import type { SourceMonster } from '../reference-source.loader';
import {
  toLootValues,
  toMonsterValues,
  toResistConflictValues,
  toResistValues,
} from './monster.mapper';

function makeSut() {
  const mockSource = {
    name: 'Dragon',
    hp: 1000,
    exp: 700,
    lookType: 34,
    dmg: [0, 120],
    speed: 26,
    color: '#5f9c4a',
    size: 36,
    hitEffect: 1,
    armor: 25,
    resist: { physical: 0, energy: 20, earth: 80, ice: -10, holy: 0, death: 0 },
    abilities: [{ element: 'fire', min: 60, max: 140 }],
    loot: [
      { name: 'gold coin', chance: 89_920, max: 102 },
      { name: 'steel shield', chance: 15_650 },
      { name: 'gold coin', chance: 100 },
    ],
  } satisfies SourceMonster;

  return { sut: toMonsterValues, mockSource };
}

describe('toMonsterValues', () => {
  it('should split the dmg pair into dmg_min and dmg_max', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('dragon', mockSource)).toMatchObject({ dmgMin: 0, dmgMax: 120 });
  });

  it('should carry the game key and the scalar fields the source declares', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('dragon', mockSource)).toMatchObject({
      gameKey: 'dragon',
      name: 'Dragon',
      hp: 1000,
      exp: 700,
      armor: 25,
      speed: 26,
      size: 36,
      color: '#5f9c4a',
      lookType: 34,
    });
  });

  it('should leave every field the source omits null', () => {
    const { sut } = makeSut();

    expect(sut('rat', { name: 'Rat', hp: 20, exp: 5 })).toMatchObject({
      armor: null,
      speed: null,
      size: null,
      dmgMin: null,
      dmgMax: null,
      ranged: null,
      missile: null,
      hitEffect: null,
      lookType: null,
      lookTypeEx: null,
      color: null,
      outfit: null,
      abilities: null,
    });
  });

  it('should stringify the numeric client ids the schema stores as text', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('dragon', { ...mockSource, missile: 4 })).toMatchObject({
      missile: '4',
      hitEffect: '1',
    });
  });
});

describe('toResistValues', () => {
  it('should emit exactly one row per element, in the shared enum order', () => {
    const { mockSource } = makeSut();

    expect(toResistValues(mockSource).map((resist) => resist.element)).toEqual([...ELEMENT_VALUES]);
  });

  it('should write an element the merged resist object omits as zero', () => {
    const { mockSource } = makeSut();

    const fire = toResistValues(mockSource).find((resist) => resist.element === 'fire');

    expect(fire).toEqual({ element: 'fire', value: 0 });
  });

  it('should keep the merged value the source declares', () => {
    const { mockSource } = makeSut();

    expect(toResistValues(mockSource)).toContainEqual({ element: 'earth', value: 80 });
    expect(toResistValues(mockSource)).toContainEqual({ element: 'ice', value: -10 });
  });
});

describe('toLootValues', () => {
  it('should key each entry by its position, so a repeated item keeps both rows', () => {
    const { mockSource } = makeSut();

    expect(toLootValues(mockSource)).toEqual([
      { entryIndex: 0, itemKey: 'gold coin', chance: 89_920, maxAmount: 102 },
      { entryIndex: 1, itemKey: 'steel shield', chance: 15_650, maxAmount: null },
      { entryIndex: 2, itemKey: 'gold coin', chance: 100, maxAmount: null },
    ]);
  });

  it('should map a monster with no loot to no rows', () => {
    expect(toLootValues({ name: 'Rat', hp: 20, exp: 5 })).toEqual([]);
  });
});

describe('toResistConflictValues', () => {
  it('should flatten one row per dropped element', () => {
    const conflicts = [
      { monster: 'dragon', dropped_from_base: { fire: 100 } },
      { monster: 'demon', dropped_from_base: { fire: 100, death: 100 } },
    ];

    expect(toResistConflictValues(conflicts)).toEqual([
      { monsterKey: 'dragon', element: 'fire', baseValue: 100 },
      { monsterKey: 'demon', element: 'fire', baseValue: 100 },
      { monsterKey: 'demon', element: 'death', baseValue: 100 },
    ]);
  });

  it('should drop a conflict naming something that is not one of the seven elements', () => {
    const conflicts = [{ monster: 'dragon', dropped_from_base: { healing: 100 } }];

    expect(toResistConflictValues(conflicts)).toEqual([]);
  });
});
