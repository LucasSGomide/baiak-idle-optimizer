import { BadRequestException } from '@nestjs/common';

import { CalibrationObservable } from './calibration-observable.enum';
import { Element } from './element.enum';
import { FilterPreset, FilterPresetSet } from './filter-preset.vo';
import { PlannerObjective } from './planner-objective.enum';
import { StatCalibration, StatCalibrationSet } from './stat-calibration.vo';
import { mockTargetContextProps, mockTrollResistances } from './target-context.mock';
import { TargetContext } from './target-context.vo';
import { Vocation } from './vocation.enum';

function makePreset(overrides: Partial<Parameters<typeof FilterPreset.create>[0]> = {}) {
  return FilterPreset.create({
    key: 'paladin_holy',
    vocation: Vocation.PALADIN,
    name: 'Holy damage',
    description: 'Holy damage and the spell power behind it',
    objective: PlannerObjective.DPS,
    emphasis: { dmg_holy: 1, atkPct: 0.5 },
    ...overrides,
  });
}

function makeSut() {
  // Holy resisted 50%, physical not at all — enough to show the resistance scaling survives the
  // preset rather than being replaced by it.
  const mockContext = TargetContext.create(
    mockTargetContextProps({
      resistances: { ...mockTrollResistances, [Element.HOLY]: 50, [Element.PHYSICAL]: 0 },
    }),
  );

  const mockCalibrations = StatCalibrationSet.create([
    StatCalibration.create({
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
    }),
  ]);

  return { mockContext, mockCalibrations };
}

describe('FilterPreset', () => {
  describe('create', () => {
    it('refuses a preset that emphasises no stat key at all', () => {
      expect(() => makePreset({ emphasis: {} })).toThrow(BadRequestException);
      expect(() => makePreset({ emphasis: {} })).toThrow(/scores every node at nothing/);
    });

    it('refuses negative emphasis — a filter selects, it does not invert', () => {
      expect(() => makePreset({ emphasis: { dmg_holy: 1, hpPct: -1 } })).toThrow(
        BadRequestException,
      );
    });

    it('refuses an empty key', () => {
      expect(() => makePreset({ key: '' })).toThrow(BadRequestException);
    });

    it('freezes the emphasis map against mutation after construction', () => {
      const emphasis = { dmg_holy: 1 };
      const sut = makePreset({ emphasis });

      emphasis.dmg_holy = 99;

      expect(sut.emphasisFor('dmg_holy')).toBe(1);
    });
  });

  describe('weightUnder', () => {
    it('scores a stat key the preset omits at nothing', () => {
      const { mockContext } = makeSut();

      // `hpPct` is a real stat with a real objective weight; it is worth nothing here only because
      // this filter did not ask for it.
      expect(makePreset().weightUnder('hpPct', mockContext)).toBe(0);
    });

    it('keeps the target resistance scaling on an offensive element stat', () => {
      const { mockContext } = makeSut();

      // `dmg_holy` at emphasis 1 against a 50%-resist target: half of what it is worth unresisted.
      expect(makePreset().weightUnder('dmg_holy', mockContext)).toBeCloseTo(0.5);
    });

    it('scales the objective weight by the emphasis rather than replacing it', () => {
      const { mockContext } = makeSut();
      const sut = makePreset({ emphasis: { dmg_holy: 0.25 } });

      expect(sut.weightUnder('dmg_holy', mockContext)).toBeCloseTo(0.125);
    });

    it('lets a measured calibration govern a stat key the preset also names', () => {
      const { mockContext, mockCalibrations } = makeSut();
      const options = { calibrations: mockCalibrations };

      // 1.56 measured, halved by the preset's 0.5 emphasis — not the hand-written 1.
      expect(makePreset().weightUnder('atkPct', mockContext, options)).toBeCloseTo(0.78);
    });

    it('scores a stat its objective does not admit at nothing, however hard the preset asks', () => {
      const { mockContext } = makeSut();
      const sut = makePreset({ objective: PlannerObjective.EHP, emphasis: { lootPct: 1 } });

      expect(sut.weightUnder('lootPct', mockContext)).toBe(0);
    });

    it('reports the raw emphasis separately, so an unpriced special can still be read', () => {
      const { mockContext } = makeSut();
      const sut = makePreset({ emphasis: { special_dodge: 1 } });

      // Nothing measured converts a special into a stat point, so it prices at nothing today —
      // but the filter did ask for it, and the blue scale reads that.
      expect(sut.weightUnder('special_dodge', mockContext)).toBe(0);
      expect(sut.emphasisFor('special_dodge')).toBe(1);
    });
  });

  describe('forObjective', () => {
    it('is a pass-through: every stat the objective admits, at its own weight', () => {
      const { mockContext } = makeSut();
      const sut = FilterPreset.forObjective(PlannerObjective.DPS);

      expect(sut.isPassThrough).toBe(true);
      expect(sut.weightUnder('atkPct', mockContext)).toBe(1);
      expect(sut.weightUnder('critDmg', mockContext)).toBe(0.5);
    });

    it('still scores a stat outside its objective at nothing', () => {
      const { mockContext } = makeSut();

      expect(
        FilterPreset.forObjective(PlannerObjective.DPS).weightUnder('lootPct', mockContext),
      ).toBe(0);
    });
  });
});

describe('FilterPresetSet', () => {
  const knightTank = makePreset({
    key: 'knight_tank',
    vocation: Vocation.KNIGHT,
    objective: PlannerObjective.EHP,
    emphasis: { hpPct: 1 },
  });
  const paladinHoly = makePreset();
  const shared = makePreset({ key: 'farming', vocation: null, emphasis: { lootPct: 1 } });

  it('refuses two presets with the same key for the same vocation', () => {
    expect(() => FilterPresetSet.create([paladinHoly, makePreset()])).toThrow(BadRequestException);
  });

  it('allows the same key under two different vocations', () => {
    expect(() =>
      FilterPresetSet.create([
        makePreset({ key: 'crit' }),
        makePreset({ key: 'crit', vocation: Vocation.MONK }),
      ]),
    ).not.toThrow();
  });

  describe('listFor', () => {
    const sut = FilterPresetSet.create([knightTank, paladinHoly, shared]);

    it("returns the vocation's own presets and the shared ones, never another vocation's", () => {
      const keys = sut.listFor(Vocation.PALADIN).map((preset) => preset.key);

      expect(keys).toContain('paladin_holy');
      expect(keys).toContain('farming');
      expect(keys).not.toContain('knight_tank');
    });

    it('always appends the five objectives, so no vocation is left without an unnarrowed filter', () => {
      for (const vocation of Object.values(Vocation)) {
        const keys = sut.listFor(vocation).map((preset) => preset.key);

        for (const objective of Object.values(PlannerObjective)) {
          expect(keys).toContain(objective);
        }
      }
    });

    it('offers the objectives even when nothing is seeded at all', () => {
      expect(FilterPresetSet.create([]).listFor(Vocation.DRUID)).toHaveLength(
        Object.values(PlannerObjective).length,
      );
    });
  });

  describe('find', () => {
    const sut = FilterPresetSet.create([knightTank, paladinHoly, shared]);

    it('resolves a seeded key for its own vocation', () => {
      expect(sut.find('paladin_holy', Vocation.PALADIN)?.name).toBe('Holy damage');
    });

    it('does not resolve another vocation’s key', () => {
      expect(sut.find('knight_tank', Vocation.PALADIN)).toBeUndefined();
    });

    it('resolves a bare objective as a pass-through preset', () => {
      expect(sut.find(PlannerObjective.DPS, Vocation.MONK)?.isPassThrough).toBe(true);
    });

    it('prefers a vocation-specific preset over a shared one of the same key', () => {
      const specific = makePreset({ key: 'farming', vocation: Vocation.PALADIN });
      const set = FilterPresetSet.create([shared, specific]);

      expect(set.find('farming', Vocation.PALADIN)?.vocation).toBe(Vocation.PALADIN);
    });
  });
});
