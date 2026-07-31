import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { StatSource } from '../../domain/value-object/stat-source.enum';
import { TalentViolationRule } from '../../domain/value-object/talent-violation-rule.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { mockStatReferenceDaoFactory } from '../dao/stat-reference.dao.mock';
import { TALENT_TREE_DAO } from '../dao/talent-tree.dao';
import { mockTalentTreeDaoFactory } from '../dao/talent-tree.dao.mock';
import {
  EvaluateTalentAllocationUseCase,
  type EvaluateTalentAllocationInputType,
} from './evaluate-talent-allocation.use-case';

async function makeSut() {
  const { mockTalentTreeDao, mockTalentTreeNodes } = mockTalentTreeDaoFactory();
  const { mockStatReferenceDao } = mockStatReferenceDaoFactory();

  mockStatReferenceDao.findTalentEffects.mockResolvedValue([
    { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
    { nodeGameKey: 'p_zealot', effectKey: 'critChance', value: 5, isPerRank: false },
  ]);

  const module = await Test.createTestingModule({
    providers: [
      EvaluateTalentAllocationUseCase,
      { provide: TALENT_TREE_DAO, useValue: mockTalentTreeDao },
      { provide: STAT_REFERENCE_DAO, useValue: mockStatReferenceDao },
    ],
  }).compile();

  const mockInput: EvaluateTalentAllocationInputType = {
    vocation: Vocation.PALADIN,
    level: 100,
    ranks: { p_might: 3, p_divine_grace: 2, p_zealot: 1 },
  };

  return {
    sut: module.get(EvaluateTalentAllocationUseCase),
    mockTalentTreeDao,
    mockStatReferenceDao,
    mockTalentTreeNodes,
    mockInput,
  };
}

describe('EvaluateTalentAllocationUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should return the cost, unspent points, stat vector and build code for a legal allocation', async () => {
      const { sut, mockInput, mockTalentTreeDao, mockStatReferenceDao } = await makeSut();

      const result = await sut.execute(mockInput);

      // p_might 3 → 6, p_divine_grace 2 → 9, p_zealot → 40.
      expect(result.spent).toBe(55);
      expect(result.budget).toBe(100);
      expect(result.unspent).toBe(45);
      // p_crusader 0, p_divine_grace 2, p_marksman 0, p_might 3, p_zealot 1 — alphabetical order.
      expect(result.buildCode).toBe('BT1-P100-02031');
      expect(result.stats).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 4.5 },
        { statKey: 'critChance', source: StatSource.TALENT, value: 5 },
      ]);

      expect(mockTalentTreeDao.listNodes).toHaveBeenCalledTimes(1);
      expect(mockTalentTreeDao.listNodes).toHaveBeenCalledWith(Vocation.PALADIN);
      expect(mockStatReferenceDao.findTalentEffects).toHaveBeenCalledTimes(1);
      expect(mockStatReferenceDao.findTalentEffects).toHaveBeenCalledWith([
        'p_crusader',
        'p_divine_grace',
        'p_marksman',
        'p_might',
        'p_zealot',
      ]);
    });

    it('should ask for every node’s effects so the vector stays dense', async () => {
      const { sut, mockInput } = await makeSut();

      const result = await sut.execute({ ...mockInput, ranks: {} });

      expect(result.stats).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 0 },
        { statKey: 'critChance', source: StatSource.TALENT, value: 0 },
      ]);
    });

    it('should reject an illegal allocation with every violation, one per offending node', async () => {
      const { sut, mockInput, mockStatReferenceDao } = await makeSut();

      const promise = sut.execute({
        ...mockInput,
        ranks: { k_fury: 1, p_marksman: 6, p_zealot: 1 },
      });

      await expect(promise).rejects.toThrow(BadRequestException);
      await expect(promise).rejects.toMatchObject({
        response: {
          violations: [
            expect.objectContaining({
              rule: TalentViolationRule.UNKNOWN_NODE,
              nodeGameKey: 'k_fury',
            }),
            expect.objectContaining({
              rule: TalentViolationRule.RANK_EXCEEDS_MAX,
              nodeGameKey: 'p_marksman',
            }),
            expect.objectContaining({
              rule: TalentViolationRule.MISSING_PREREQUISITE,
              nodeGameKey: 'p_marksman',
            }),
            expect.objectContaining({
              rule: TalentViolationRule.MISSING_PREREQUISITE,
              nodeGameKey: 'p_zealot',
            }),
          ],
        },
      });

      // A rejected allocation has no stat vector, so the effects read never happens.
      expect(mockStatReferenceDao.findTalentEffects).not.toHaveBeenCalled();
    });

    it('should reject an over-budget allocation reporting spent and available', async () => {
      const { sut, mockInput } = await makeSut();

      const promise = sut.execute({ ...mockInput, level: 10 });

      await expect(promise).rejects.toMatchObject({
        response: {
          violations: [
            expect.objectContaining({
              rule: TalentViolationRule.OVER_BUDGET,
              message: 'Over budget: 55 points spent, 10 available',
            }),
          ],
        },
      });
    });

    it('should report a vocation with no seeded tree as not found', async () => {
      const { sut, mockInput, mockTalentTreeDao } = await makeSut();
      mockTalentTreeDao.listNodes.mockResolvedValue([]);

      await expect(sut.execute(mockInput)).rejects.toThrow(NotFoundException);
    });
  });

  /** Gotcha #4, made mechanical: a use case that reached for another would blur this one's reads. */
  describe('its dependencies', () => {
    it('should import no other use case', () => {
      const source = readFileSync(
        join(__dirname, 'evaluate-talent-allocation.use-case.ts'),
        'utf8',
      );

      expect(source).not.toMatch(/from\s+['"][^'"]*\.use-case['"]/);
    });
  });
});
