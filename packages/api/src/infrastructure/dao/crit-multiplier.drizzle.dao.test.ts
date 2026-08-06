import { DrizzleCritMultiplierDao } from './crit-multiplier.drizzle.dao';

/**
 * Non-negotiable #7: a DAO is read-only. Worth asserting without a database here in particular —
 * this one feeds a seeded weight, and a DAO that could also write is one step from a measurement
 * that edits the thing it measures.
 */
describe('DrizzleCritMultiplierDao', () => {
  it('should expose read methods only', () => {
    const methods = Object.getOwnPropertyNames(DrizzleCritMultiplierDao.prototype).filter(
      (name) => name !== 'constructor',
    );

    expect(methods).toEqual(
      expect.arrayContaining(['listCritMultipliers', 'listCritMultipliersByFoe']),
    );
    expect(methods.filter((name) => /^(save|upsert|insert|update|delete)/.test(name))).toEqual([]);
  });
});
