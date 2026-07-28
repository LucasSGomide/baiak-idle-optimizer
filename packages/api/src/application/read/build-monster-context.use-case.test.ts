import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { Element } from '../../domain/value-object/element.enum';
import { TargetContextKind } from '../../domain/value-object/target-context-kind.enum';
import { TargetVariant } from '../../domain/value-object/target-variant.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { TARGET_REFERENCE_DAO } from '../dao/target-reference.dao';
import {
  mockMonsterReadModel,
  mockSnapshotMultipliers,
  mockTargetReferenceDaoFactory,
} from '../dao/target-reference.dao.mock';
import {
  BuildMonsterContextUseCase,
  type BuildMonsterContextInputType,
} from './build-monster-context.use-case';

const INPUT: BuildMonsterContextInputType = {
  monsterId: 1,
  variant: TargetVariant.MONSTER,
  vocation: Vocation.KNIGHT,
  level: 100,
};

async function makeSut() {
  const { mockTargetReferenceDao, mockMonster, mockMultipliers } = mockTargetReferenceDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      BuildMonsterContextUseCase,
      { provide: TARGET_REFERENCE_DAO, useValue: mockTargetReferenceDao },
    ],
  }).compile();

  return {
    sut: module.get(BuildMonsterContextUseCase),
    mockTargetReferenceDao,
    mockMonster,
    mockMultipliers,
  };
}

describe('BuildMonsterContextUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should carry the monster’s seven resistances through untouched', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute(INPUT);

      expect(context.resistances).toEqual({
        [Element.PHYSICAL]: 0,
        [Element.ENERGY]: 20,
        [Element.EARTH]: -10,
        [Element.FIRE]: 0,
        [Element.ICE]: 0,
        [Element.HOLY]: 10,
        [Element.DEATH]: -10,
      });
    });

    it('should scale effective HP by the variant multiplier', async () => {
      const { sut } = await makeSut();

      // Troll's 50 HP under the server's `monster` 200%.
      expect((await sut.execute(INPUT)).effectiveHp).toBe(100);
    });

    it('should scale a stage boss harder than ordinary trash, from the same monster', async () => {
      const { sut } = await makeSut();

      const trash = await sut.execute(INPUT);
      const stageBoss = await sut.execute({ ...INPUT, variant: TargetVariant.STAGE_BOSS });

      // 200% versus 300% — the ratio is the snapshot's, not a constant in the builder.
      expect(stageBoss.effectiveHp / trash.effectiveHp).toBeCloseTo(300 / 200, 10);
    });

    it('should take the multipliers from the snapshot, so a retuned server changes the context', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();

      const before = await sut.execute(INPUT);

      mockTargetReferenceDao.findLatestMultipliers.mockResolvedValue(
        mockSnapshotMultipliers({
          snapshotId: 2,
          monsterMult: { config: { monster: { hp: 400, atk: 200, def: 150, exp: 100 } } },
        }),
      );

      const after = await sut.execute(INPUT);

      expect(before.effectiveHp).toBe(100);
      expect(after.effectiveHp).toBe(200);
      expect(after.snapshotId).toBe(2);
      expect(after.hash).not.toBe(before.hash);
    });

    it('should reject a snapshot whose monster_mult declares nothing for the variant', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findLatestMultipliers.mockResolvedValue(
        mockSnapshotMultipliers({ monsterMult: { config: {} } }),
      );

      await expect(sut.execute(INPUT)).rejects.toThrow(/stageBoss|monster/);
    });

    it('should not treat a BASE immunity as absolute — the merged row is what it reads', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      // `monster_resist` holds the OVERRIDE-merged result; `BASE` claimed 100 (immune) for earth,
      // and the merge dropped it into `resist_conflict`. Earth must stay hittable here.
      mockTargetReferenceDao.findMonster.mockResolvedValue(
        mockMonsterReadModel({
          resists: [
            { element: Element.PHYSICAL, value: 0 },
            { element: Element.ENERGY, value: 0 },
            { element: Element.EARTH, value: -10 },
            { element: Element.FIRE, value: 0 },
            { element: Element.ICE, value: 0 },
            { element: Element.HOLY, value: 0 },
            { element: Element.DEATH, value: 0 },
          ],
        }),
      );

      const context = await sut.execute(INPUT);

      expect(context.resistances[Element.EARTH]).toBe(-10);
      expect(context.isVulnerableTo(Element.EARTH)).toBe(true);
      expect(context.resistances[Element.EARTH]).not.toBe(100);
    });

    it('should derive the incoming damage mix from the basic attack and the abilities', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findMonster.mockResolvedValue(
        mockMonsterReadModel({
          dmgMin: 0,
          dmgMax: 20,
          abilities: [
            // 10 expected per 2000ms, same as the basic attack's mean-10 per 2000ms.
            { element: 'fire', min: 0, max: 20, chance: 100, intervalMs: 2000 },
            // Healing is not incoming damage and must not dilute the mix.
            { element: 'healing', min: 500, max: 500, chance: 100, intervalMs: 2000 },
          ],
        }),
      );

      const context = await sut.execute(INPUT);

      expect(context.incomingDamageMix[Element.PHYSICAL]).toBeCloseTo(0.5, 10);
      expect(context.incomingDamageMix[Element.FIRE]).toBeCloseTo(0.5, 10);
      expect(
        Object.values(context.incomingDamageMix).reduce((sum, share) => sum + share, 0),
      ).toBeCloseTo(1, 10);
    });

    it.each([
      [TargetVariant.MONSTER, TargetContextKind.HUNT],
      [TargetVariant.BOSS, TargetContextKind.BOSS_RUN],
      [TargetVariant.STAGE_BOSS, TargetContextKind.STAGE_BOSS],
    ])('should map the %s variant to the %s kind', async (variant, kind) => {
      const { sut } = await makeSut();

      expect((await sut.execute({ ...INPUT, variant })).kind).toBe(kind);
    });

    it('should flag a stage boss unverified and name the fields doc 12 has not resolved', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute({ ...INPUT, variant: TargetVariant.STAGE_BOSS });

      expect(context.isUncertain).toBe(true);
      expect(context.unverifiedFields).toEqual(
        expect.arrayContaining(['effectiveHp', 'incomingDamageMix']),
      );
    });

    it('should leave ordinary trash free of the boss uncertainty', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute(INPUT);

      expect(context.unverifiedFields).not.toContain('effectiveHp');
      expect(context.unverifiedFields).not.toContain('incomingDamageMix');
    });

    it('should state the fight duration as unknown rather than inventing one for a lone monster', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute(INPUT);

      expect(context.expectedFightDurationMs).toBeUndefined();
      expect(context.unverifiedFields).toContain('expectedFightDurationMs');
      expect(context.monsterCount).toBe(1);
      expect(context.spawnCadenceMs).toBeUndefined();
    });

    it('should carry the character constraints it was given', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute({ ...INPUT, vocation: Vocation.DRUID, level: 42 });

      expect(context.constraints.vocation).toBe(Vocation.DRUID);
      expect(context.constraints.level).toBe(42);
    });

    it('should throw NotFound when no monster carries the id', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findMonster.mockResolvedValue(undefined);

      await expect(sut.execute({ ...INPUT, monsterId: 404 })).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFound when no snapshot has been seeded to scale by', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findLatestMultipliers.mockResolvedValue(undefined);

      await expect(sut.execute(INPUT)).rejects.toThrow(NotFoundException);
    });
  });
});
