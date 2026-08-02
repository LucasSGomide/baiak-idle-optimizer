import { CalibrationObservable } from '../../domain/value-object/calibration-observable.enum';
import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type { StatCalibrationDao, StatCalibrationReadModel } from './stat-calibration.dao';

/**
 * A calibration row shaped like the seeded ones. Defaults to `atkPct`'s measured weight because it
 * is the reference every other weight is read against.
 */
export function mockStatCalibrationReadModelFactory(
  overrides?: Partial<StatCalibrationReadModel>,
): { mockStatCalibrationReadModel: StatCalibrationReadModel } {
  return {
    mockStatCalibrationReadModel: {
      statKey: 'atkPct',
      objective: PlannerObjective.DPS,
      vocation: null,
      weight: 1.56,
      intervalLow: 0.96,
      intervalHigh: 2.16,
      observable: CalibrationObservable.DAMAGE_RATE,
      measuredFrom: 22,
      measuredTo: 8,
      captureIds: [13, 14, 18, 19],
      isExplained: true,
      measuredAt: new Date('2026-08-02T00:00:00.000Z'),
      ...overrides,
    },
  };
}

/** The knight/paladin `special_tactics` pair — the reason the table is keyed on vocation at all. */
export function mockVocationSplitCalibrationsFactory(): {
  mockKnightCalibration: StatCalibrationReadModel;
  mockPaladinCalibration: StatCalibrationReadModel;
} {
  const { mockStatCalibrationReadModel: mockKnightCalibration } =
    mockStatCalibrationReadModelFactory({
      statKey: 'special_tactics',
      vocation: Vocation.KNIGHT,
      weight: 0.56,
      intervalLow: 0.06,
      intervalHigh: 1.07,
      observable: CalibrationObservable.PARTY_DAMAGE_RATE,
      measuredFrom: 10,
      measuredTo: 3,
    });

  const { mockStatCalibrationReadModel: mockPaladinCalibration } =
    mockStatCalibrationReadModelFactory({
      statKey: 'special_tactics',
      vocation: Vocation.PALADIN,
      weight: -0.09,
      intervalLow: -0.45,
      intervalHigh: 0.28,
      observable: CalibrationObservable.PARTY_DAMAGE_RATE,
      measuredFrom: 10,
      measuredTo: 0,
    });

  return { mockKnightCalibration, mockPaladinCalibration };
}

export function mockStatCalibrationDaoFactory(): {
  mockStatCalibrationDao: jest.Mocked<StatCalibrationDao>;
} {
  const mockStatCalibrationDao: jest.Mocked<StatCalibrationDao> = {
    listCalibrations: jest.fn().mockResolvedValue([]),
  };

  return { mockStatCalibrationDao };
}
