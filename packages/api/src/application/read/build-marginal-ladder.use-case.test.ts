import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DAMAGE_MODEL } from '../../domain/value-object/objective-weighting.vo';
import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_CALIBRATION_DAO } from '../dao/stat-calibration.dao';
import {
  mockStatCalibrationDaoFactory,
  mockStatCalibrationReadModelFactory,
  mockVocationSplitCalibrationsFactory,
} from '../dao/stat-calibration.dao.mock';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { mockStatReferenceDaoFactory } from '../dao/stat-reference.dao.mock';
import { TALENT_TREE_DAO } from '../dao/talent-tree.dao';
import { mockTalentTreeDaoFactory } from '../dao/talent-tree.dao.mock';
import { TARGET_REFERENCE_DAO } from '../dao/target-reference.dao';
import { mockTargetReferenceDaoFactory } from '../dao/target-reference.dao.mock';
import {
  BuildMarginalLadderUseCase,
  type BuildMarginalLadderInputType,
} from './build-marginal-ladder.use-case';

async function makeSut() {
  const { mockTalentTreeDao } = mockTalentTreeDaoFactory();
  const { mockStatReferenceDao } = mockStatReferenceDaoFactory();
  const { mockTargetReferenceDao } = mockTargetReferenceDaoFactory();
  const { mockStatCalibrationDao } = mockStatCalibrationDaoFactory();

  mockStatReferenceDao.findTalentEffects.mockResolvedValue([
    { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 2, isPerRank: true },
    { nodeGameKey: 'p_zealot', effectKey: 'critChance', value: 8, isPerRank: false },
  ]);

  const module = await Test.createTestingModule({
    providers: [
      BuildMarginalLadderUseCase,
      { provide: TALENT_TREE_DAO, useValue: mockTalentTreeDao },
      { provide: STAT_REFERENCE_DAO, useValue: mockStatReferenceDao },
      { provide: TARGET_REFERENCE_DAO, useValue: mockTargetReferenceDao },
      { provide: STAT_CALIBRATION_DAO, useValue: mockStatCalibrationDao },
    ],
  }).compile();

  const mockInput: BuildMarginalLadderInputType = {
    vocation: Vocation.PALADIN,
    level: 100,
    ranks: { p_might: 3 },
    objective: PlannerObjective.DPS,
    huntId: 1,
  };

  return {
    sut: module.get(BuildMarginalLadderUseCase),
    mockTalentTreeDao,
    mockStatReferenceDao,
    mockStatCalibrationDao,
    mockTargetReferenceDao,
    mockInput,
  };
}

describe('BuildMarginalLadderUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should rank the legal next points against the hunt, reporting the budget left', async () => {
      const { sut, mockInput } = await makeSut();

      const { ladder, spent } = await sut.execute(mockInput);

      // p_might at rank 3 costs 6 of the level's 100 points.
      expect(spent).toBe(6);
      expect(ladder.budgetRemaining).toBe(94);
      expect(ladder.entries.length).toBeGreaterThan(0);
      expect(ladder.objective).toBe(PlannerObjective.DPS);
    });

    it('should always report the ranking as uncertain, naming the unmodelled damage roll', async () => {
      const { sut, mockInput } = await makeSut();

      const { ladder } = await sut.execute(mockInput);

      expect(ladder.isUncertain).toBe(true);
      expect(ladder.unverifiedFields).toContain(DAMAGE_MODEL);
    });

    it('should return the context it ranked against, so the caller knows the target', async () => {
      const { sut, mockInput } = await makeSut();

      const { context } = await sut.execute(mockInput);

      expect(context.targetKey).toBeDefined();
      expect(context.resistances).toBeDefined();
    });

    it('should price a point from the measured weight and say which stats it priced', async () => {
      const { sut, mockInput, mockStatCalibrationDao } = await makeSut();
      const { mockStatCalibrationReadModel } = mockStatCalibrationReadModelFactory();
      mockStatCalibrationDao.listCalibrations.mockResolvedValue([mockStatCalibrationReadModel]);

      const { ladder } = await sut.execute(mockInput);

      expect(mockStatCalibrationDao.listCalibrations).toHaveBeenCalledTimes(1);
      expect(ladder.calibratedFields).toContain('atkPct');
    });

    it('should rank identically to the flat weights when nothing is calibrated yet', async () => {
      const { sut, mockInput, mockStatCalibrationDao } = await makeSut();
      mockStatCalibrationDao.listCalibrations.mockResolvedValue([]);

      const { ladder } = await sut.execute(mockInput);

      expect(ladder.calibratedFields).toEqual([]);
      expect(ladder.entries.length).toBeGreaterThan(0);
    });

    it('should price a vocation-split stat for the tree it is ranking', async () => {
      const { sut, mockInput, mockStatCalibrationDao, mockStatReferenceDao } = await makeSut();
      const { mockKnightCalibration, mockPaladinCalibration } =
        mockVocationSplitCalibrationsFactory();
      mockStatCalibrationDao.listCalibrations.mockResolvedValue([
        mockKnightCalibration,
        mockPaladinCalibration,
      ]);
      mockStatReferenceDao.findTalentEffects.mockResolvedValue([
        { nodeGameKey: 'p_might', effectKey: 'special_tactics', value: 1, isPerRank: true },
      ]);

      const { ladder } = await sut.execute(mockInput);

      // The input is a paladin, whose measured weight is negative — so the point scores nothing and
      // the knight's +0.56 must not have been used.
      const entry = ladder.entries.find((each) => each.nodeGameKey === 'p_might');

      expect(ladder.calibratedFields).toContain('special_tactics');
      expect(entry?.scorePerPoint).toBeLessThan(0);
    });

    it('should refuse to rank from an illegal allocation rather than ranking nonsense', async () => {
      const { sut, mockInput } = await makeSut();

      await expect(sut.execute({ ...mockInput, ranks: { p_zealot: 1 } })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should report an unknown hunt as not found', async () => {
      const { sut, mockInput, mockTargetReferenceDao } = await makeSut();
      mockTargetReferenceDao.findHunt.mockResolvedValue(undefined);

      await expect(sut.execute(mockInput)).rejects.toThrow(NotFoundException);
    });

    it('should report a vocation with no seeded tree as not found', async () => {
      const { sut, mockInput, mockTalentTreeDao } = await makeSut();
      mockTalentTreeDao.listNodes.mockResolvedValue([]);

      await expect(sut.execute(mockInput)).rejects.toThrow(NotFoundException);
    });
  });

  /** Gotcha #4 — the hunt context comes from the shared util, never from the context use case. */
  describe('its dependencies', () => {
    it('should import no other use case', () => {
      const source = readFileSync(join(__dirname, 'build-marginal-ladder.use-case.ts'), 'utf8');

      expect(source).not.toMatch(/from\s+['"][^'"]*\.use-case['"]/);
    });
  });
});
