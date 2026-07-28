import { BadRequestException } from '@nestjs/common';

import { TargetVariant } from './target-variant.enum';
import { VariantMultipliers } from './variant-multipliers.vo';

/** `data/server-config.json`'s `adminConfig.monsterMult`, verbatim. */
const SNAPSHOT_MULT = {
  config: {
    boss: { hp: 150, atk: 200, def: 300, exp: 100 },
    monster: { hp: 200, atk: 200, def: 150, exp: 100 },
    stageBoss: { hp: 300, atk: 200, def: 300, exp: 200 },
  },
  defaults: {
    monster: { hp: 100, exp: 100, atk: 100, def: 100 },
    boss: { hp: 100, exp: 100, atk: 100, def: 100 },
    stageBoss: { hp: 100, exp: 100, atk: 100, def: 100 },
  },
};

describe('VariantMultipliers', () => {
  describe('fromSnapshot', () => {
    it.each([
      [TargetVariant.MONSTER, 200],
      [TargetVariant.BOSS, 150],
      [TargetVariant.STAGE_BOSS, 300],
    ])('should read the %s row of the snapshot config', (variant, hpPercentage) => {
      expect(VariantMultipliers.fromSnapshot(SNAPSHOT_MULT, variant).hpPercentage).toBe(
        hpPercentage,
      );
    });

    it('should read the snapshot’s camelCase key for a stage boss', () => {
      const sut = VariantMultipliers.fromSnapshot(SNAPSHOT_MULT, TargetVariant.STAGE_BOSS);

      expect(sut.expPercentage).toBe(200);
      expect(sut.defencePercentage).toBe(300);
    });

    it('should read `config`, not `defaults` — the latter is the baseline it fell back from', () => {
      const sut = VariantMultipliers.fromSnapshot(SNAPSHOT_MULT, TargetVariant.MONSTER);

      expect(sut.hpPercentage).not.toBe(100);
    });

    it.each([
      ['no config at all', {}],
      ['no row for the variant', { config: {} }],
      ['a row missing a stat', { config: { monster: { hp: 200, atk: 200 } } }],
      ['a non-numeric stat', { config: { monster: { hp: '200', atk: 1, def: 1, exp: 1 } } }],
      ['a blob that is not an object', 'monsterMult'],
    ])('should reject a snapshot with %s', (_label, monsterMult) => {
      expect(() => VariantMultipliers.fromSnapshot(monsterMult, TargetVariant.MONSTER)).toThrow(
        BadRequestException,
      );
    });
  });

  describe('scaling', () => {
    it('should treat 100 as a no-op and 200 as a doubling', () => {
      const sut = VariantMultipliers.create({ hp: 200, atk: 100, def: 100, exp: 100 });

      expect(sut.scaleHp(50)).toBe(100);
      expect(sut.scaleAttack(50)).toBe(50);
      expect(sut.scaleExp(20)).toBe(20);
    });

    it('should reject a non-positive percentage rather than zeroing a stat', () => {
      expect(() => VariantMultipliers.create({ hp: 0, atk: 100, def: 100, exp: 100 })).toThrow(
        BadRequestException,
      );
    });
  });
});
