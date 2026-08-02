import { Element } from './element.enum';
import { FilterPreset } from './filter-preset.vo';
import { PlannerObjective } from './planner-objective.enum';
import {
  EXECUTE_WINDOW,
  scoreSpecialEffect,
  type SpecialScoreType,
} from './special-effect-scoring.vo';
import { SpecialUnratedReason } from './special-unrated-reason.enum';
import { mockTargetContextProps, mockTrollResistances } from './target-context.mock';
import { TargetContext } from './target-context.vo';
import { Vocation } from './vocation.enum';

function makeContext(
  overrides: { monsterCount?: number; resistances?: Record<string, number> } = {},
) {
  return TargetContext.create(
    mockTargetContextProps({
      monsterCount: overrides.monsterCount ?? 1,
      resistances: (overrides.resistances ?? mockTrollResistances) as never,
    }),
  );
}

function makePreset(
  emphasis: Record<string, number>,
  objective: PlannerObjective = PlannerObjective.DPS,
) {
  return FilterPreset.create({
    key: 'test_filter',
    vocation: Vocation.KNIGHT,
    name: 'Test',
    description: 'A filter shaped for one assertion',
    objective,
    emphasis,
  });
}

describe('scoreSpecialEffect', () => {
  describe('cleave and chain read the target count', () => {
    it('should score a cleave at nothing against a single monster', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_slash',
        value: 40,
        preset: makePreset({ special_slash: 1 }),
        context: makeContext({ monsterCount: 1 }),
      });

      // `monsterCount` is 1 for a single monster, so there is nothing adjacent to cleave into.
      expect(result).toEqual({ kind: 'scored', value: 0, unverified: [] });
    });

    it('should scale a cleave with the number of extra targets', () => {
      const preset = makePreset({ special_slash: 1 });

      const two = scoreSpecialEffect({
        statKey: 'special_slash',
        value: 40,
        preset,
        context: makeContext({ monsterCount: 2 }),
      });
      const four = scoreSpecialEffect({
        statKey: 'special_slash',
        value: 40,
        preset,
        context: makeContext({ monsterCount: 4 }),
      });

      expect(two).toMatchObject({ kind: 'scored', value: 40 });
      expect(four).toMatchObject({ kind: 'scored', value: 120 });
    });

    it('should cap a chain at the targets that actually exist', () => {
      const preset = makePreset({ special_chain: 1 });

      // One jump available, three ranks of jumps bought: the extra ranks hit nothing.
      const result = scoreSpecialEffect({
        statKey: 'special_chain',
        value: 3,
        preset,
        context: makeContext({ monsterCount: 2 }),
      });

      expect(result).toMatchObject({ kind: 'scored', value: 60 });
    });
  });

  describe('element pierce composes with the resistance law', () => {
    it('should be worth nothing against a target that resists nothing', () => {
      const context = makeContext({
        resistances: { ...mockTrollResistances, [Element.PHYSICAL]: 0 },
      });

      const result = scoreSpecialEffect({
        statKey: 'special_element_pierce',
        value: 20,
        preset: makePreset({ special_element_pierce: 1, dmg_physical: 1 }),
        context,
      });

      expect(result).toMatchObject({ kind: 'scored', value: 0 });
    });

    it('should be worth more against a target that resists more', () => {
      const preset = makePreset({ special_element_pierce: 1, dmg_holy: 1 });

      const lightlyResisted = scoreSpecialEffect({
        statKey: 'special_element_pierce',
        value: 20,
        preset,
        context: makeContext({
          resistances: { ...mockTrollResistances, [Element.HOLY]: 20 },
        }),
      });
      const heavilyResisted = scoreSpecialEffect({
        statKey: 'special_element_pierce',
        value: 20,
        preset,
        context: makeContext({
          resistances: { ...mockTrollResistances, [Element.HOLY]: 60 },
        }),
      });

      // `1 − R(1 − p)` over `1 − R`: at R=0.2 that is 4/80 = 5%, at R=0.6 it is 12/40 = 30%.
      expect(lightlyResisted).toMatchObject({ kind: 'scored' });
      expect(heavilyResisted).toMatchObject({ kind: 'scored' });
      expect(
        (heavilyResisted as Extract<SpecialScoreType, { kind: 'scored' }>).value,
      ).toBeGreaterThan((lightlyResisted as Extract<SpecialScoreType, { kind: 'scored' }>).value);
      expect((lightlyResisted as Extract<SpecialScoreType, { kind: 'scored' }>).value).toBeCloseTo(
        5,
      );
      expect((heavilyResisted as Extract<SpecialScoreType, { kind: 'scored' }>).value).toBeCloseTo(
        30,
      );
    });
  });

  describe('dodge', () => {
    it('should score as the effective-HP multiplier rather than the raw chance', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_dodge',
        value: 10,
        preset: makePreset({ special_dodge: 1 }, PlannerObjective.EHP),
        context: makeContext(),
      });

      // `1/(1 − 0.10)` is a 11.1% gain, not 10%.
      expect(result).toMatchObject({ kind: 'scored' });
      expect((result as Extract<SpecialScoreType, { kind: 'scored' }>).value).toBeCloseTo(11.11, 1);
    });

    it('should be unrated under a damage filter — it is not what was asked for', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_dodge',
        value: 10,
        preset: makePreset({ special_dodge: 1 }, PlannerObjective.DPS),
        context: makeContext(),
      });

      expect(result).toEqual({
        kind: 'unrated',
        reason: SpecialUnratedReason.NOT_ASKED_FOR,
      });
    });
  });

  describe('precision and execute', () => {
    it('should score a second-shot chance as its own percentage of output', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_precision',
        value: 6,
        preset: makePreset({ special_precision: 1 }),
        context: makeContext(),
      });

      expect(result).toMatchObject({ kind: 'scored', value: 6 });
    });

    it('should score execute under the flat-damage assumption and name it', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_execute',
        value: 40,
        preset: makePreset({ special_execute: 1 }),
        context: makeContext(),
      });

      // 40% more damage over the 25% of the fight the flat assumption puts under the threshold.
      expect(result).toMatchObject({ kind: 'scored', value: 10 });
      expect((result as Extract<SpecialScoreType, { kind: 'scored' }>).unverified).toContain(
        EXECUTE_WINDOW,
      );
    });

    it('should never score execute without naming its assumption', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_execute',
        value: 40,
        preset: makePreset({ special_execute: 1 }),
        context: makeContext(),
      });

      expect(
        (result as Extract<SpecialScoreType, { kind: 'scored' }>).unverified.length,
      ).toBeGreaterThan(0);
    });
  });

  describe('what stays unrated, and why', () => {
    it.each([
      ['special_tactics', SpecialUnratedReason.UNDOCUMENTED],
      ['special_momentum', SpecialUnratedReason.NOT_MODELLED],
      ['special_gift_of_life', SpecialUnratedReason.NOT_COLLECTED],
    ])('should leave %s unrated with a reason rather than scored at zero', (statKey, reason) => {
      const result = scoreSpecialEffect({
        statKey,
        value: 10,
        preset: makePreset({ [statKey]: 1 }),
        context: makeContext({ monsterCount: 5 }),
      });

      expect(result).toEqual({ kind: 'unrated', reason });
    });

    it('should leave an effect the filter never asked for unrated', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_precision',
        value: 6,
        preset: makePreset({ dmg_holy: 1 }),
        context: makeContext(),
      });

      expect(result).toEqual({
        kind: 'unrated',
        reason: SpecialUnratedReason.NOT_ASKED_FOR,
      });
    });

    it('should leave an effect key no model covers unrated rather than silently zero', () => {
      const result = scoreSpecialEffect({
        statKey: 'special_something_new',
        value: 10,
        preset: makePreset({ special_something_new: 1 }),
        context: makeContext(),
      });

      expect(result).toEqual({
        kind: 'unrated',
        reason: SpecialUnratedReason.NOT_MODELLED,
      });
    });
  });
});
