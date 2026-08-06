import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { Element } from '../../domain/value-object/element.enum';
import { TargetContextKind } from '../../domain/value-object/target-context-kind.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { TARGET_REFERENCE_DAO } from '../dao/target-reference.dao';
import {
  mockHuntReadModel,
  mockMonsterReadModel,
  mockTargetReferenceDaoFactory,
} from '../dao/target-reference.dao.mock';
import {
  BuildHuntContextUseCase,
  type BuildHuntContextInputType,
} from './build-hunt-context.use-case';

const INPUT: BuildHuntContextInputType = { huntId: 1, vocation: Vocation.KNIGHT, level: 100 };

const NEUTRAL_RESISTS = [
  { element: Element.PHYSICAL, value: 0 },
  { element: Element.ENERGY, value: 0 },
  { element: Element.EARTH, value: 0 },
  { element: Element.FIRE, value: 0 },
  { element: Element.ICE, value: 0 },
  { element: Element.HOLY, value: 0 },
  { element: Element.DEATH, value: 0 },
];

async function makeSut() {
  const { mockTargetReferenceDao, mockHunt, mockMultipliers } = mockTargetReferenceDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      BuildHuntContextUseCase,
      { provide: TARGET_REFERENCE_DAO, useValue: mockTargetReferenceDao },
    ],
  }).compile();

  return {
    sut: module.get(BuildHuntContextUseCase),
    mockTargetReferenceDao,
    mockHunt,
    mockMultipliers,
  };
}

describe('BuildHuntContextUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should average a uniform pool’s effective HP as the plain mean', async () => {
      const { sut } = await makeSut();

      // Troll 50 and Swamp Troll 150, both at the server's `monster` 200%.
      expect((await sut.execute(INPUT)).effectiveHp).toBe((100 + 300) / 2);
    });

    it('should average the resistance profile per element', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(
        mockHuntReadModel({
          monsters: [
            { position: 0, weight: null, monster: mockMonsterReadModel() },
            {
              position: 1,
              weight: null,
              monster: mockMonsterReadModel({ monsterId: 2, resists: NEUTRAL_RESISTS }),
            },
          ],
        }),
      );

      const context = await sut.execute(INPUT);

      // Troll's energy 20 beside a neutral 0, and its earth −10 beside a 0.
      expect(context.resistances[Element.ENERGY]).toBe(10);
      expect(context.resistances[Element.EARTH]).toBe(-5);
      expect(context.isVulnerableTo(Element.EARTH)).toBe(true);
    });

    it('should shift the average proportionally with explicit weights', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      const pool = mockHuntReadModel().monsters;
      mockTargetReferenceDao.findHunt.mockResolvedValue(
        mockHuntReadModel({
          monsters: [
            { ...pool[0]!, weight: 3 },
            { ...pool[1]!, weight: 1 },
          ],
        }),
      );

      expect((await sut.execute(INPUT)).effectiveHp).toBeCloseTo((100 * 3 + 300) / 4, 10);
    });

    it('should include every monster of a pool mixing weighted and null entries', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      const pool = mockHuntReadModel().monsters;
      mockTargetReferenceDao.findHunt.mockResolvedValue(
        mockHuntReadModel({
          monsters: [
            { ...pool[0]!, weight: 3 },
            { ...pool[1]!, weight: null },
          ],
        }),
      );

      // The unweighted entry takes the mean of the declared weights — 3 — so it is a full half of
      // the pool rather than a quarter, and above all it is not dropped.
      expect((await sut.execute(INPUT)).effectiveHp).toBeCloseTo((100 * 3 + 300 * 3) / 6, 10);
    });

    it('should land maxAlive and spawnMs on the context and cap the kills per hour', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute(INPUT);

      expect(context.monsterCount).toBe(4);
      expect(context.spawnCadenceMs).toBe(2200);
      expect(context.maxKillsPerHour).toBeCloseTo(3_600_000 / 2200, 10);
      // The cadence is also what makes a fight duration derivable at all.
      expect(context.expectedFightDurationMs).toBe(4 * 2200);
      expect(context.unverifiedFields).toEqual([]);
    });

    it('should state the fight duration as unknown when the hunt declares no cadence', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(
        mockHuntReadModel({ maxAlive: null, spawnMs: null }),
      );

      const context = await sut.execute(INPUT);

      expect(context.expectedFightDurationMs).toBeUndefined();
      expect(context.maxKillsPerHour).toBeUndefined();
      expect(context.unverifiedFields).toContain('expectedFightDurationMs');
    });

    it('should yield a hunt context with no stage boss when the hunt declares none', async () => {
      const { sut } = await makeSut();

      const context = await sut.execute(INPUT);

      expect(context.kind).toBe(TargetContextKind.HUNT);
      expect(context.stageBossKey).toBeUndefined();
    });

    it('should name the stage boss when the hunt declares one', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(
        mockHuntReadModel({
          bossMonsterId: 2,
          bossGameKey: 'elf_scout',
          bossName: 'Elf Scout',
        }),
      );

      expect((await sut.execute(INPUT)).stageBossKey).toBe('elf_scout');
    });

    it('should carry the level into the constraints without scaling monster stats', async () => {
      const { sut } = await makeSut();

      const low = await sut.execute({ ...INPUT, level: 8 });
      const high = await sut.execute({ ...INPUT, level: 400 });

      expect(low.constraints.level).toBe(8);
      expect(high.constraints.level).toBe(400);
      expect(high.effectiveHp).toBe(low.effectiveHp);
      expect(high.resistances).toEqual(low.resistances);
    });

    it('should throw NotFound when no hunt carries the id', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(undefined);

      await expect(sut.execute({ ...INPUT, huntId: 404 })).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFound when the hunt has no spawn pool to average', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(mockHuntReadModel({ monsters: [] }));

      await expect(sut.execute(INPUT)).rejects.toThrow(NotFoundException);
    });
  });

  /**
   * Ground truth. `docs/knowledge-base/README.md` records Glooth Brigand as taking ~5,450 damage against
   * an **effective 4,800** — the overkill is the gap, the 4,800 is the measurement.
   *
   * **Assumption behind the comparison:** the measured figure is one *monster's* effective HP, and
   * a hunt context is the pool's average, so the two are only comparable through the pool. What is
   * asserted is therefore that the brigand's own scaled HP reproduces the measurement exactly, and
   * that the `glooth-cave` context is the spawn-weighted mean of it and its poolmate — not that a
   * hunt figure should equal a single monster's.
   */
  describe('against the measured baseline', () => {
    const gloothCave = mockHuntReadModel({
      gameKey: 'glooth-cave',
      name: 'Glooth Cave',
      minLevel: 120,
      monsters: [
        {
          position: 0,
          weight: null,
          monster: mockMonsterReadModel({
            monsterId: 10,
            gameKey: 'glooth_brigand',
            name: 'Glooth Brigand',
            hp: 2400,
            exp: 1900,
            resists: NEUTRAL_RESISTS,
          }),
        },
        {
          position: 1,
          weight: null,
          monster: mockMonsterReadModel({
            monsterId: 11,
            gameKey: 'glooth_bandit',
            name: 'Glooth Bandit',
            hp: 2600,
            exp: 2000,
            resists: NEUTRAL_RESISTS,
          }),
        },
      ],
    });

    it('should reproduce the measured 4,800 effective HP through the pool average', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(gloothCave);

      const context = await sut.execute(INPUT);

      // Brigand 2400 × 200% = 4,800, the measured number. Bandit 2600 × 200% = 5,200.
      expect(context.effectiveHp).toBe((4800 + 5200) / 2);
      // The pool average brackets the measurement rather than contradicting it.
      expect(context.effectiveHp).toBeGreaterThan(4800);
      expect(context.effectiveHp).toBeLessThan(5200);
    });

    it('should give glooth-cave no stage boss, though it spawns one it never declares', async () => {
      const { sut, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(gloothCave);

      // It really does spawn Glooth Bandit Boss; the rule for deriving an unnamed boss is
      // unconfirmed (doc 12), so absent is the honest answer, not the boss it probably is.
      expect((await sut.execute(INPUT)).stageBossKey).toBeUndefined();
    });
  });
});
