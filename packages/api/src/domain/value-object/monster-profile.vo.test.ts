import { BadRequestException } from '@nestjs/common';

import { Element } from './element.enum';
import {
  BASIC_ATTACK_INTERVAL_MS,
  MonsterProfile,
  type MonsterStatsType,
} from './monster-profile.vo';
import { mockTrollResistances } from './target-context.mock';
import { VariantMultipliers } from './variant-multipliers.vo';

const UNSCALED = VariantMultipliers.create({ hp: 100, atk: 100, def: 100, exp: 100 });

function makeStats(overrides?: Partial<MonsterStatsType>): MonsterStatsType {
  return {
    hp: 50,
    exp: 20,
    dmgMin: 0,
    dmgMax: 20,
    abilities: [],
    resistances: mockTrollResistances,
    ...overrides,
  };
}

describe('MonsterProfile', () => {
  describe('fromStats', () => {
    it('should apply the HP and exp multipliers', () => {
      const sut = MonsterProfile.fromStats(
        makeStats(),
        VariantMultipliers.create({ hp: 300, atk: 100, def: 100, exp: 200 }),
      );

      expect(sut.hp).toBe(150);
      expect(sut.exp).toBe(40);
    });

    it('should read the basic attack as physical damage on the source’s own cadence', () => {
      const sut = MonsterProfile.fromStats(makeStats(), UNSCALED);

      // mean(0, 20) every 2000ms.
      expect(sut.damagePerSecond[Element.PHYSICAL]).toBeCloseTo(
        10 / (BASIC_ATTACK_INTERVAL_MS / 1000),
        10,
      );
    });

    it('should scale every damage figure by the attack multiplier', () => {
      const sut = MonsterProfile.fromStats(
        makeStats(),
        VariantMultipliers.create({ hp: 100, atk: 200, def: 100, exp: 100 }),
      );

      expect(sut.damagePerSecond[Element.PHYSICAL]).toBeCloseTo(20 / 2, 10);
    });

    it('should weight an ability by its chance and its own interval', () => {
      const sut = MonsterProfile.fromStats(
        makeStats({
          dmgMin: undefined,
          dmgMax: undefined,
          abilities: [{ element: 'fire', min: 60, max: 140, chance: 50, intervalMs: 1000 }],
        }),
        UNSCALED,
      );

      // mean(60, 140) = 100, half the time, once a second.
      expect(sut.damagePerSecond[Element.FIRE]).toBeCloseTo(50, 10);
      expect(sut.damagePerSecond[Element.PHYSICAL]).toBe(0);
    });

    it('should drop a healing ability — it is not incoming damage', () => {
      const sut = MonsterProfile.fromStats(
        makeStats({
          dmgMin: undefined,
          dmgMax: undefined,
          abilities: [
            { element: 'healing', min: 500_000, max: 1_000_000, chance: 100, intervalMs: 5000 },
            { element: 'death', min: 10, max: 10, chance: 100, intervalMs: 1000 },
          ],
        }),
        UNSCALED,
      );

      expect(sut.totalDamagePerSecond).toBeCloseTo(10, 10);
      expect(sut.incomingDamageMix[Element.DEATH]).toBe(1);
    });

    it('should leave the mix all zeroes for a creature that deals no damage at all', () => {
      const sut = MonsterProfile.fromStats(
        makeStats({ dmgMin: undefined, dmgMax: undefined }),
        UNSCALED,
      );

      expect(sut.totalDamagePerSecond).toBe(0);
      expect(Object.values(sut.incomingDamageMix)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });

    it('should reject a monster whose resistance profile is short an element', () => {
      const { [Element.ICE]: _dropped, ...short } = mockTrollResistances;

      expect(() =>
        MonsterProfile.fromStats(
          makeStats({ resistances: short as Record<Element, number> }),
          UNSCALED,
        ),
      ).toThrow(BadRequestException);
    });
  });

  describe('average', () => {
    const weak = MonsterProfile.fromStats(makeStats({ hp: 50, exp: 20 }), UNSCALED);
    const strong = MonsterProfile.fromStats(makeStats({ hp: 150, exp: 40 }), UNSCALED);

    it('should be the plain mean when the pool spawns uniformly', () => {
      const sut = MonsterProfile.average([
        { profile: weak, weight: 1 },
        { profile: strong, weight: 1 },
      ]);

      expect(sut.hp).toBe(100);
      expect(sut.exp).toBe(30);
    });

    it('should shift proportionally with explicit weights', () => {
      const sut = MonsterProfile.average([
        { profile: weak, weight: 3 },
        { profile: strong, weight: 1 },
      ]);

      expect(sut.hp).toBeCloseTo((50 * 3 + 150) / 4, 10);
    });

    it('should average resistances per element', () => {
      const neutral = MonsterProfile.fromStats(
        makeStats({
          resistances: {
            [Element.PHYSICAL]: 0,
            [Element.ENERGY]: 0,
            [Element.EARTH]: 0,
            [Element.FIRE]: 0,
            [Element.ICE]: 0,
            [Element.HOLY]: 0,
            [Element.DEATH]: 0,
          },
        }),
        UNSCALED,
      );

      const sut = MonsterProfile.average([
        { profile: weak, weight: 1 },
        { profile: neutral, weight: 1 },
      ]);

      expect(sut.resistances[Element.ENERGY]).toBe(10);
      // A pool that is half vulnerable stays vulnerable — averaging never clamps to zero.
      expect(sut.resistances[Element.EARTH]).toBe(-5);
    });

    it('should reject an empty pool rather than returning a zeroed profile', () => {
      expect(() => MonsterProfile.average([])).toThrow(BadRequestException);
    });

    it('should reject a pool whose weights sum to nothing', () => {
      expect(() => MonsterProfile.average([{ profile: weak, weight: 0 }])).toThrow(
        BadRequestException,
      );
    });
  });
});
