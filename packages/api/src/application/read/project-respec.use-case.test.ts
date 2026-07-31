import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DAMAGE_MODEL } from '../../domain/value-object/objective-weighting.vo';
import { TalentViolationRule } from '../../domain/value-object/talent-violation-rule.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { mockStatReferenceDaoFactory } from '../dao/stat-reference.dao.mock';
import { TALENT_TREE_DAO } from '../dao/talent-tree.dao';
import { mockTalentTreeDaoFactory } from '../dao/talent-tree.dao.mock';
import { ProjectRespecUseCase, type ProjectRespecInputType } from './project-respec.use-case';

async function makeSut() {
  const { mockTalentTreeDao } = mockTalentTreeDaoFactory();
  const { mockStatReferenceDao } = mockStatReferenceDaoFactory();

  mockStatReferenceDao.findTalentEffects.mockResolvedValue([
    { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 2, isPerRank: true },
    { nodeGameKey: 'p_crusader', effectKey: 'dmg_ice', value: 4, isPerRank: true },
  ]);

  const module = await Test.createTestingModule({
    providers: [
      ProjectRespecUseCase,
      { provide: TALENT_TREE_DAO, useValue: mockTalentTreeDao },
      { provide: STAT_REFERENCE_DAO, useValue: mockStatReferenceDao },
    ],
  }).compile();

  const mockInput: ProjectRespecInputType = {
    vocation: Vocation.PALADIN,
    level: 100,
    currentRanks: { p_might: 3 },
    proposedRanks: { p_might: 1, p_crusader: 2 },
  };

  return {
    sut: module.get(ProjectRespecUseCase),
    mockTalentTreeDao,
    mockStatReferenceDao,
    mockInput,
  };
}

describe('ProjectRespecUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should project the point accounting and the stat delta', async () => {
      const { sut, mockInput } = await makeSut();

      const projection = await sut.execute(mockInput);

      expect(projection.pointsFreed).toBe(6);
      expect(projection.proposedCost).toBe(10);
      expect(projection.budget).toBe(100);
      expect(projection.statDelta.find((entry) => entry.statKey === 'atkPct')?.value).toBe(-4);
      expect(projection.unverifiedFields).toContain(DAMAGE_MODEL);
    });

    it('should ask for every node’s effects so both vectors share a key set', async () => {
      const { sut, mockInput, mockStatReferenceDao } = await makeSut();

      await sut.execute(mockInput);

      expect(mockStatReferenceDao.findTalentEffects).toHaveBeenCalledTimes(1);
      expect(mockStatReferenceDao.findTalentEffects).toHaveBeenCalledWith([
        'p_crusader',
        'p_divine_grace',
        'p_marksman',
        'p_might',
        'p_zealot',
      ]);
    });

    it('should reject an illegal proposal with its violations and project nothing', async () => {
      const { sut, mockInput, mockStatReferenceDao } = await makeSut();

      const promise = sut.execute({ ...mockInput, proposedRanks: { p_zealot: 1 } });

      await expect(promise).rejects.toThrow(BadRequestException);
      await expect(promise).rejects.toMatchObject({
        response: {
          violations: [
            expect.objectContaining({
              rule: TalentViolationRule.MISSING_PREREQUISITE,
              nodeGameKey: 'p_zealot',
            }),
          ],
        },
      });

      // Nothing is projected from a build the game would refuse.
      expect(mockStatReferenceDao.findTalentEffects).not.toHaveBeenCalled();
    });

    it('should reject a proposal that costs more than the level budget', async () => {
      const { sut, mockInput } = await makeSut();

      const promise = sut.execute({ ...mockInput, level: 5 });

      await expect(promise).rejects.toMatchObject({
        response: {
          violations: [expect.objectContaining({ rule: TalentViolationRule.OVER_BUDGET })],
        },
      });
    });

    it('should still project when the current build is illegal for the level', async () => {
      const { sut, mockInput } = await makeSut();

      // The character already holds it and the game accepted it — only the proposal is judged.
      const projection = await sut.execute({
        ...mockInput,
        currentRanks: { p_might: 10, p_crusader: 4 },
      });

      expect(projection.proposedCost).toBe(10);
    });

    it('should report a vocation with no seeded tree as not found', async () => {
      const { sut, mockInput, mockTalentTreeDao } = await makeSut();
      mockTalentTreeDao.listNodes.mockResolvedValue([]);

      await expect(sut.execute(mockInput)).rejects.toThrow(NotFoundException);
    });
  });

  describe('its dependencies', () => {
    it('should import no other use case (gotcha #4)', () => {
      const source = readFileSync(join(__dirname, 'project-respec.use-case.ts'), 'utf8');

      expect(source).not.toMatch(/from\s+['"][^'"]*\.use-case['"]/);
    });
  });
});
