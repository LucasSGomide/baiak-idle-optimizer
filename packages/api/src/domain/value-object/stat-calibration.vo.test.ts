import { BadRequestException } from '@nestjs/common';

import { CalibrationObservable } from './calibration-observable.enum';
import { PlannerObjective } from './planner-objective.enum';
import {
  StatCalibration,
  StatCalibrationSet,
  type StatCalibrationPropsType,
} from './stat-calibration.vo';
import { Vocation } from './vocation.enum';

type MakeSutPropsType = {
  overrides?: Partial<StatCalibrationPropsType>;
};

function makeSut(props?: MakeSutPropsType) {
  const mockProps: StatCalibrationPropsType = {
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
    ...props?.overrides,
  };

  const sut = StatCalibration.create(mockProps);

  return { sut, mockProps };
}

describe('StatCalibration', () => {
  describe('create', () => {
    it('should carry the observable, the interval, the measured totals and every source capture', () => {
      const { sut, mockProps } = makeSut();

      expect(sut.observable).toBe(CalibrationObservable.DAMAGE_RATE);
      expect(sut.intervalLow).toBe(0.96);
      expect(sut.intervalHigh).toBe(2.16);
      expect(sut.measuredFrom).toBe(22);
      expect(sut.measuredTo).toBe(8);
      expect(sut.captureIds).toEqual(mockProps.captureIds);
    });

    it('should reject a calibration citing fewer than two captures', () => {
      expect(() => makeSut({ overrides: { captureIds: [13] } })).toThrow(BadRequestException);
    });

    it('should reject a calibration measured between two identical stat totals', () => {
      expect(() => makeSut({ overrides: { measuredFrom: 8, measuredTo: 8 } })).toThrow(
        BadRequestException,
      );
    });

    it('should reject an inverted interval', () => {
      expect(() => makeSut({ overrides: { intervalLow: 2.16, intervalHigh: 0.96 } })).toThrow(
        BadRequestException,
      );
    });

    it('should accept a weight of zero, which is a result rather than an absence', () => {
      const { sut } = makeSut({
        overrides: {
          statKey: 'attackSpeedPct',
          weight: 0,
          intervalLow: null,
          intervalHigh: null,
          isExplained: false,
        },
      });

      expect(sut.weight).toBe(0);
      expect(sut.isExplained).toBe(false);
    });
  });

  describe('spansZero', () => {
    it('should report an interval crossing zero rather than presenting a point estimate', () => {
      const { sut } = makeSut({ overrides: { intervalLow: -0.45, intervalHigh: 0.28 } });

      expect(sut.spansZero).toBe(true);
    });

    it('should not report an interval that stays above zero', () => {
      const { sut } = makeSut();

      expect(sut.spansZero).toBe(false);
    });

    it('should not treat an absent interval as spanning zero', () => {
      const { sut } = makeSut({ overrides: { intervalLow: null, intervalHigh: null } });

      expect(sut.spansZero).toBe(false);
    });
  });

  describe('extrapolationFrom', () => {
    it('should report nothing for a total inside the measured contrast', () => {
      const { sut } = makeSut();

      expect(sut.extrapolationFrom(15)).toBe(0);
    });

    it('should report the distance outside the contrast as a share of its span', () => {
      const { sut } = makeSut();

      // Measured across 8 → 22, a span of 14. A total of 36 sits 14 above the top of it.
      expect(sut.extrapolationFrom(36)).toBe(1);
    });
  });
});

describe('StatCalibrationSet', () => {
  function makeSetSut() {
    const { sut: knight } = makeSut({
      overrides: {
        statKey: 'special_tactics',
        vocation: Vocation.KNIGHT,
        weight: 0.56,
        measuredFrom: 10,
        measuredTo: 3,
      },
    });
    const { sut: paladin } = makeSut({
      overrides: {
        statKey: 'special_tactics',
        vocation: Vocation.PALADIN,
        weight: -0.09,
        measuredFrom: 10,
        measuredTo: 0,
      },
    });
    const { sut: agnostic } = makeSut();

    const sut = StatCalibrationSet.create([knight, paladin, agnostic]);

    return { sut, knight, paladin, agnostic };
  }

  describe('find', () => {
    it('should prefer the calibration measured on the given vocation', () => {
      const { sut, knight } = makeSetSut();

      expect(sut.find('special_tactics', PlannerObjective.DPS, Vocation.KNIGHT)).toBe(knight);
    });

    it('should give the same stat key an opposite answer for a different vocation', () => {
      const { sut, paladin } = makeSetSut();

      expect(sut.find('special_tactics', PlannerObjective.DPS, Vocation.PALADIN)).toBe(paladin);
    });

    it('should fall back to the vocation-agnostic calibration when none was measured on that vocation', () => {
      const { sut, agnostic } = makeSetSut();

      expect(sut.find('atkPct', PlannerObjective.DPS, Vocation.KNIGHT)).toBe(agnostic);
    });

    it('should find nothing for a vocation-specific stat when no vocation is given', () => {
      const { sut } = makeSetSut();

      expect(sut.find('special_tactics', PlannerObjective.DPS)).toBeUndefined();
    });

    it('should not answer for an objective the stat was not measured against', () => {
      const { sut } = makeSetSut();

      expect(sut.find('atkPct', PlannerObjective.EHP)).toBeUndefined();
    });

    it('should find nothing for an uncalibrated stat key', () => {
      const { sut } = makeSetSut();

      expect(sut.find('spellDmgPct', PlannerObjective.DPS)).toBeUndefined();
    });
  });

  describe('empty', () => {
    it('should answer nothing, so an unseeded database falls back to the flat weights', () => {
      const sut = StatCalibrationSet.empty();

      expect(sut.isEmpty).toBe(true);
      expect(sut.find('atkPct', PlannerObjective.DPS)).toBeUndefined();
    });
  });
});
