import { chunked, seederNames } from './static-data.seeder';

describe('seederNames', () => {
  it('should report every seeder in the order it runs', () => {
    expect(seederNames()).toEqual([
      'seedServerConfig',
      'seedMonsters',
      'seedHunts',
      'seedBosses',
      'seedItems',
      'seedImbuements',
      'seedTalentNodes',
      'seedSpells',
      'seedStatCalibrations',
      'seedMissileAbilities',
      'seedFilterPresets',
    ]);
  });
});

describe('chunked', () => {
  it('should split a list into batches of at most the given size', () => {
    expect(chunked([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('should return no batches for an empty list', () => {
    expect(chunked([])).toEqual([]);
  });
});
