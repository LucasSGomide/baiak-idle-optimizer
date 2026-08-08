import { Vocation } from '../../domain/value-object/vocation.enum';
import type {
  AttackReconciliationDao,
  AttackReconciliationRowReadModel,
} from './attack-reconciliation.dao';

/**
 * Capture 68 against Rupture, rounded: 717 ticks and 1,375 boss hits from one paladin, which is
 * more single-target data than either arm of the whole `p_rapid` experiment carried.
 */
export function mockReconciliationRow(
  overrides?: Partial<AttackReconciliationRowReadModel>,
): AttackReconciliationRowReadModel {
  return {
    captureId: 68,
    waveId: 900,
    characterId: 1,
    characterName: 'Finório',
    vocation: Vocation.PALADIN,
    ticks: 717,
    meanIntervalMs: 1951,
    emptyTicks: 7,
    dealt: 1_375,
    matched: 1_360,
    unmatched: 15,
    matchedAmount: 4_000_000,
    // The split capture 68 cannot have: it predates the projectile frames, so every hit in it is
    // unattributed. The mock carries a resolved split because the runs roadmap 49 records will.
    matchedAmountBySource: {
      basic: 1_600_000,
      spell: 2_400_000,
      weaponElement: 0,
      unattributed: 0,
    },
    basicHits: 700,
    basicGapMedianMs: 1951,
    ...overrides,
  };
}

export function mockAttackReconciliationDaoFactory() {
  const mockReconciliationRows = [mockReconciliationRow()];

  const mockAttackReconciliationDao: jest.Mocked<AttackReconciliationDao> = {
    listReconciliation: jest.fn().mockResolvedValue(mockReconciliationRows),
  };

  return { mockAttackReconciliationDao, mockReconciliationRows };
}
