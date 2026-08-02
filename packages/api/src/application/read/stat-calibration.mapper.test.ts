import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import {
  mockStatCalibrationReadModelFactory,
  mockVocationSplitCalibrationsFactory,
} from '../dao/stat-calibration.dao.mock';
import { toStatCalibrationSet } from './stat-calibration.mapper';

describe('toStatCalibrationSet', () => {
  it('should map rows into a set the ladder can price from', () => {
    const { mockStatCalibrationReadModel } = mockStatCalibrationReadModelFactory();

    const sut = toStatCalibrationSet([mockStatCalibrationReadModel]);

    expect(sut.find('atkPct', PlannerObjective.DPS)?.weight).toBe(1.56);
  });

  it('should keep both vocations of a stat measured to differ by holder', () => {
    const { mockKnightCalibration, mockPaladinCalibration } =
      mockVocationSplitCalibrationsFactory();

    const sut = toStatCalibrationSet([mockKnightCalibration, mockPaladinCalibration]);

    expect(sut.find('special_tactics', PlannerObjective.DPS, Vocation.KNIGHT)?.weight).toBe(0.56);
    expect(sut.find('special_tactics', PlannerObjective.DPS, Vocation.PALADIN)?.weight).toBe(-0.09);
  });

  it('should drop an unusable row rather than failing every planner that reads the table', () => {
    const { mockStatCalibrationReadModel: valid } = mockStatCalibrationReadModelFactory();
    const { mockStatCalibrationReadModel: unusable } = mockStatCalibrationReadModelFactory({
      statKey: 'critChance',
      captureIds: [1],
    });

    const sut = toStatCalibrationSet([valid, unusable]);

    expect(sut.all).toHaveLength(1);
    expect(sut.find('critChance', PlannerObjective.DPS)).toBeUndefined();
  });

  it('should map an empty table to an empty set', () => {
    expect(toStatCalibrationSet([]).isEmpty).toBe(true);
  });
});
