import { CalibrationObservable } from './calibration-observable.enum';
import { Element } from './element.enum';
import { scoreStatDelta, UNVERIFIED_STAT_KEYS, weightFor } from './objective-weighting.vo';
import { PlannerObjective } from './planner-objective.enum';
import { StatCalibration, StatCalibrationSet } from './stat-calibration.vo';
import { StatSource } from './stat-source.enum';
import type { StatEntryType } from './stat-vector.vo';
import { mockTargetContextProps, mockTrollResistances } from './target-context.mock';
import { TargetContext } from './target-context.vo';
import { Vocation } from './vocation.enum';

function makeCalibration(overrides: Partial<Parameters<typeof StatCalibration.create>[0]> = {}) {
  return StatCalibration.create({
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
  });
}

function makeSut() {
  const mockContext = TargetContext.create(
    mockTargetContextProps({
      // Holy resisted 50%, physical not at all — so a calibrated element weight can be shown to be
      // scaled by resistance rather than replacing it.
      resistances: { ...mockTrollResistances, [Element.HOLY]: 50, [Element.PHYSICAL]: 0 },
    }),
  );

  const mockCalibrations = StatCalibrationSet.create([
    makeCalibration(),
    makeCalibration({ statKey: 'dmg_holy', weight: 0.94, measuredFrom: 21.2, measuredTo: 6.2 }),
    makeCalibration({
      statKey: 'attackSpeedPct',
      weight: 0,
      intervalLow: null,
      intervalHigh: null,
      // A measured, explained zero — the mechanism is that the extra attacks have nothing to land
      // on, not that the measurement failed.
      isExplained: true,
      measuredFrom: 15,
      measuredTo: 1.5,
    }),
    makeCalibration({
      statKey: 'special_tactics',
      vocation: Vocation.KNIGHT,
      weight: 0.56,
      measuredFrom: 10,
      measuredTo: 3,
    }),
    makeCalibration({
      statKey: 'special_tactics',
      vocation: Vocation.PALADIN,
      weight: -0.09,
      intervalLow: -0.45,
      intervalHigh: 0.28,
      measuredFrom: 10,
      measuredTo: 0,
    }),
  ]);

  return { mockContext, mockCalibrations };
}

describe('weightFor', () => {
  it('should return the calibrated weight when one exists for the stat key', () => {
    const { mockContext, mockCalibrations } = makeSut();

    expect(
      weightFor('atkPct', PlannerObjective.DPS, mockContext, { calibrations: mockCalibrations }),
    ).toBe(1.56);
  });

  it('should fall back to the hand-written weight for a stat key with no calibration', () => {
    const { mockContext, mockCalibrations } = makeSut();

    expect(
      weightFor('spellDmgPct', PlannerObjective.DPS, mockContext, {
        calibrations: mockCalibrations,
      }),
    ).toBe(1);
  });

  it('should fall back to the hand-written weight when no calibration is supplied at all', () => {
    const { mockContext } = makeSut();

    expect(weightFor('atkPct', PlannerObjective.DPS, mockContext)).toBe(1);
  });

  it('should prefer the calibration measured on the given vocation', () => {
    const { mockContext, mockCalibrations } = makeSut();

    expect(
      weightFor('special_tactics', PlannerObjective.DPS, mockContext, {
        calibrations: mockCalibrations,
        vocation: Vocation.KNIGHT,
      }),
    ).toBe(0.56);
  });

  it('should price the same stat differently for a different vocation', () => {
    const { mockContext, mockCalibrations } = makeSut();

    expect(
      weightFor('special_tactics', PlannerObjective.DPS, mockContext, {
        calibrations: mockCalibrations,
        vocation: Vocation.PALADIN,
      }),
    ).toBe(-0.09);
  });

  it('should still scale a calibrated element stat by the target resistance', () => {
    const { mockContext, mockCalibrations } = makeSut();

    // 0.94 calibrated, halved by a 50% holy resistance — resistance is measured independently and
    // a calibration must not swallow it.
    expect(
      weightFor('dmg_holy', PlannerObjective.DPS, mockContext, { calibrations: mockCalibrations }),
    ).toBeCloseTo(0.47, 10);
  });

  it('should leave an uncalibrated element stat on the resistance term alone', () => {
    const { mockContext, mockCalibrations } = makeSut();

    expect(
      weightFor('dmg_fire', PlannerObjective.DPS, mockContext, { calibrations: mockCalibrations }),
    ).toBe(1);
  });
});

describe('scoreStatDelta', () => {
  function delta(statKey: string, value: number): StatEntryType[] {
    return [{ statKey, value, source: StatSource.TALENT }];
  }

  it('should name a stat priced from a measured weight', () => {
    const { mockContext, mockCalibrations } = makeSut();

    const result = scoreStatDelta(delta('atkPct', 2), PlannerObjective.DPS, mockContext, {
      calibrations: mockCalibrations,
    });

    expect(result.score).toBeCloseTo(3.12, 10);
    expect(result.calibrated).toEqual(['atkPct']);
  });

  it('should report a calibrated zero as calibrated rather than as unpriced', () => {
    const { mockContext, mockCalibrations } = makeSut();

    const result = scoreStatDelta(delta('attackSpeedPct', 5), PlannerObjective.DPS, mockContext, {
      calibrations: mockCalibrations,
    });

    expect(result.score).toBe(0);
    expect(result.calibrated).toEqual(['attackSpeedPct']);
  });

  it('should no longer call attackSpeedPct unverified now that its zero is explained', () => {
    // Inverted when roadmap 38 gap A closed. The stat works and buys no damage *because* the
    // party's output is bound by what is alive to hit — measured and understood, so it leaves. Its
    // uncalibrated sibling has no such explanation and stays.
    expect(UNVERIFIED_STAT_KEYS).not.toContain('attackSpeedPct');
    expect(UNVERIFIED_STAT_KEYS).toContain('attackSpeed');
  });

  it('should still name an unverified term that a calibration priced', () => {
    const { mockContext, mockCalibrations } = makeSut();

    const result = scoreStatDelta(delta('atkPct', 2), PlannerObjective.DPS, mockContext, {
      calibrations: mockCalibrations,
    });

    expect(result.unverified).toEqual(['atkPct']);
  });

  it('should report nothing as calibrated when no calibration is supplied', () => {
    const { mockContext } = makeSut();

    const result = scoreStatDelta(delta('atkPct', 2), PlannerObjective.DPS, mockContext);

    expect(result.score).toBe(2);
    expect(result.calibrated).toEqual([]);
  });
});
