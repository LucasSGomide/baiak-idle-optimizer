import type { SourceBoss } from '../reference-source.type';
import { toBossValues } from './boss.mapper';

function makeSut() {
  const mockSource = {
    id: 'oberon',
    name: 'Grand Master Oberon',
    minLevel: 100,
    bossKey: 'grand_master_oberon',
    summons: ['falcon_knight', 'falcon_paladin'],
    summonCount: 4,
    rarity: 'archfoe',
    rarityDerived: true,
  } satisfies SourceBoss;

  return { sut: toBossValues, mockSource };
}

describe('toBossValues', () => {
  it('should key the boss by bossKey, never by the source id', () => {
    const { sut, mockSource } = makeSut();

    expect(sut(mockSource)).toMatchObject({
      gameKey: 'grand_master_oberon',
      minLevel: 100,
    });
  });

  it('should number each summon by its position in the source array', () => {
    const { sut, mockSource } = makeSut();

    expect(sut(mockSource).summons).toEqual([
      { position: 0, monsterKey: 'falcon_knight' },
      { position: 1, monsterKey: 'falcon_paladin' },
    ]);
  });

  it.each(['bane', 'archfoe', 'nemesis'])('should carry the rarity %s through', (rarity) => {
    const { sut, mockSource } = makeSut();

    expect(sut({ ...mockSource, rarity }).rarity).toBe(rarity);
  });

  it('should refuse a rarity outside the enum rather than dropping it', () => {
    const { sut, mockSource } = makeSut();

    expect(() => sut({ ...mockSource, rarity: 'mythical' })).toThrow('mythical');
  });

  it('should carry summonCount even when the source names no summons', () => {
    const { sut, mockSource } = makeSut();
    const { summons: _summons, ...countOnly } = mockSource;

    expect(sut(countOnly)).toMatchObject({ summonCount: 4, summons: [] });
  });

  it('should leave summonCount null and summons empty on the 93 that summon nothing', () => {
    const { sut, mockSource } = makeSut();
    const { summons: _summons, summonCount: _summonCount, ...alone } = mockSource;

    expect(sut(alone)).toMatchObject({ summonCount: null, summons: [] });
  });

  it('should not carry rarityDerived — it is provenance, not seeded state', () => {
    const { sut, mockSource } = makeSut();

    expect(sut(mockSource)).not.toHaveProperty('rarityDerived');
  });
});
