import type { SourceTalentNode } from '../reference-source.loader';
import { toTalentNodeValues, vocationForLetter } from './talent-node.mapper';

function makeSut() {
  const mockSource = {
    name: 'Fury',
    tier: 0,
    col: 1,
    kind: 'small',
    cost: 1,
    max: 10,
    req: [],
    per_rank: { atkPct: 1.5 },
  } satisfies SourceTalentNode;

  return { sut: toTalentNodeValues, mockSource };
}

describe('vocationForLetter', () => {
  it.each([
    ['K', 'knight'],
    ['P', 'paladin'],
    ['S', 'sorcerer'],
    ['D', 'druid'],
    ['M', 'monk'],
  ])('should map %s to %s', (letter, vocation) => {
    expect(vocationForLetter(letter)).toBe(vocation);
  });

  it('should reject an unknown letter', () => {
    expect(() => vocationForLetter('X')).toThrow('X');
  });
});

describe('toTalentNodeValues', () => {
  it('should map max to maxRank and req to requires, carrying the scalar fields', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('K', 'k_fury', mockSource)).toMatchObject({
      gameKey: 'k_fury',
      vocation: 'knight',
      name: 'Fury',
      tier: 0,
      col: 1,
      kind: 'small',
      cost: 1,
      maxRank: 10,
      requires: [],
      description: null,
      special: null,
    });
  });

  it('should flag a small node effect as per-rank', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('K', 'k_fury', mockSource).effects).toEqual([
      { effectKey: 'atkPct', value: 1.5, isPerRank: true },
    ]);
  });

  it('should flag a notable node effect as applying once', () => {
    const { sut, mockSource } = makeSut();

    const notable = sut('K', 'k_combat_mastery', {
      ...mockSource,
      kind: 'notable',
      cost: 50,
      max: 1,
      per_rank: { atkPct: 8, armorFlat: 8 },
    });

    expect(notable.effects).toEqual([
      { effectKey: 'atkPct', value: 8, isPerRank: false },
      { effectKey: 'armorFlat', value: 8, isPerRank: false },
    ]);
  });

  it('should keep absorb_all as the single source key it is, never seven rows', () => {
    const { sut, mockSource } = makeSut();

    const resilience = sut('K', 'k_resilience', {
      ...mockSource,
      per_rank: { absorb_all: 0.1 },
    });

    expect(resilience.effects).toEqual([{ effectKey: 'absorb_all', value: 0.1, isPerRank: true }]);
  });

  it('should carry prerequisite game keys as plain strings', () => {
    const { sut, mockSource } = makeSut();

    expect(sut('K', 'k_haste', { ...mockSource, req: ['k_fury'] }).requires).toEqual(['k_fury']);
  });
});
