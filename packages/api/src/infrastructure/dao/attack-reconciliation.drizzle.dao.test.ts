import { DrizzleAttackReconciliationDao } from './attack-reconciliation.drizzle.dao';

/**
 * Non-negotiable #7: a DAO is read-only. This is the one thing about it worth asserting without a
 * database — a `save` sneaking onto a read model's DAO is how the two write paths for one table
 * appear, and by then it is a refactor rather than a review comment.
 */
describe('DrizzleAttackReconciliationDao', () => {
  it('should expose read methods only', () => {
    const methods = Object.getOwnPropertyNames(DrizzleAttackReconciliationDao.prototype).filter(
      (name) => name !== 'constructor',
    );

    expect(methods).toContain('listReconciliation');
    expect(methods.filter((name) => /^(save|upsert|insert|update|delete)/.test(name))).toEqual([]);
  });
});
