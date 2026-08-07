import { CalibrationObservable } from './calibration-observable.enum';
import { Element } from './element.enum';
import {
  isPricedByAnyObjective,
  scoreStatDelta,
  UNVERIFIED_STAT_KEYS,
  weightFor,
} from './objective-weighting.vo';
import { PlannerObjective } from './planner-objective.enum';
import { STAT_KEY_BY_ATTRIBUTE_GAME_ID } from './rarity-attribute-stat-key.vo';
import { StatCalibration, StatCalibrationSet } from './stat-calibration.vo';
import { StatSource } from './stat-source.enum';
import { expandEffectKey, type StatEntryType } from './stat-vector.vo';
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
      // Measured but unexplained: the stat works, the damage does not follow, and why is open.
      isExplained: false,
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

  /**
   * `absorb_<element>` is the winning spelling; `protect<Element>` is the alias. Both had to price
   * identically — the six rolled protections used to score zero while the talent-sourced ones did
   * not, which is half of roadmap 48.
   */
  it.each(Object.values(Element))('should price protect%s as absorb_%s does', (element) => {
    const { mockContext } = makeSut();
    const protect = `protect${element.charAt(0).toUpperCase()}${element.slice(1)}`;

    expect(weightFor(protect, PlannerObjective.EHP, mockContext)).toBe(
      weightFor(`absorb_${element}`, PlannerObjective.EHP, mockContext),
    );
  });

  it('should keep the absorb spellings scoring exactly as they did', () => {
    const { mockContext } = makeSut();

    expect(weightFor('absorb_fire', PlannerObjective.EHP, mockContext)).toBe(
      mockContext.incomingDamageMix[Element.FIRE],
    );
    expect(weightFor('absorb.fire', PlannerObjective.EHP, mockContext)).toBe(
      mockContext.incomingDamageMix[Element.FIRE],
    );
  });

  it('should keep a protection defensive rather than reading it as element damage', () => {
    const { mockContext } = makeSut();

    expect(weightFor('protectFire', PlannerObjective.DPS, mockContext)).toBe(0);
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

  it('should keep attackSpeedPct unverified despite it carrying a measured weight', () => {
    // The measurement is the anomaly: the stat provably works and provably buys no damage, so
    // having a number must not be mistaken for understanding it. Briefly removed on 2026-08-06 on
    // an explanation that turned out to be circular, and restored the same day.
    expect(UNVERIFIED_STAT_KEYS).toContain('attackSpeedPct');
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

  it('should name a key no objective prices as unweighted', () => {
    const { mockContext } = makeSut();

    const result = scoreStatDelta(delta('onslaught', 4), PlannerObjective.DPS, mockContext);

    expect(result.score).toBe(0);
    expect(result.unweighted).toEqual(['onslaught']);
  });

  it('should report an unweighted key even when it carries no value', () => {
    const { mockContext } = makeSut();

    const result = scoreStatDelta(delta('onslaught', 0), PlannerObjective.DPS, mockContext);

    expect(result.unweighted).toEqual(['onslaught']);
  });

  it('should not call a calibrated zero unweighted', () => {
    const { mockContext, mockCalibrations } = makeSut();

    const result = scoreStatDelta(delta('attackSpeedPct', 5), PlannerObjective.DPS, mockContext, {
      calibrations: mockCalibrations,
    });

    // Both score zero. Only one of them is an admission that nothing knows what it is worth.
    expect(result.score).toBe(0);
    expect(result.unweighted).toEqual([]);
  });

  it('should not call a key unweighted merely because this objective ignores it', () => {
    const { mockContext } = makeSut();

    const result = scoreStatDelta(delta('lifeLeech', 3), PlannerObjective.DPS, mockContext);

    expect(result.score).toBe(0);
    expect(result.unweighted).toEqual([]);
  });
});

describe('isPricedByAnyObjective', () => {
  it.each(['onslaught', 'mpRegenPct'])(
    'should report %s as priced by nothing',
    (statKey: string) => {
      expect(isPricedByAnyObjective(statKey)).toBe(false);
    },
  );

  it('should report every other stat key the rolled-attribute map produces as priced', () => {
    // Expanded exactly as flattening expands it: `absorb_all` never reaches a scorer intact.
    const unpriced = Object.values(STAT_KEY_BY_ATTRIBUTE_GAME_ID)
      .flatMap((statKey) => expandEffectKey(statKey))
      .filter((statKey) => !isPricedByAnyObjective(statKey));

    // The whole point of roadmap 48: nothing rolled scores zero by accident any more. What is left
    // is unpriced on purpose and says so out loud.
    expect(new Set(unpriced)).toEqual(new Set(['onslaught', 'mpRegenPct']));
  });
});
