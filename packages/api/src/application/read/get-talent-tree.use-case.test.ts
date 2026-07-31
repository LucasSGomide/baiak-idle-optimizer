import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { mockStatReferenceDaoFactory } from '../dao/stat-reference.dao.mock';
import { TALENT_TREE_DAO } from '../dao/talent-tree.dao';
import { mockTalentTreeDaoFactory } from '../dao/talent-tree.dao.mock';
import { GetTalentTreeUseCase } from './get-talent-tree.use-case';

async function makeSut() {
  const { mockTalentTreeDao, mockTalentTreeNodes } = mockTalentTreeDaoFactory();
  const { mockStatReferenceDao } = mockStatReferenceDaoFactory();

  mockStatReferenceDao.findTalentEffects.mockResolvedValue([
    { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
    { nodeGameKey: 'p_zealot', effectKey: 'critChance', value: 5, isPerRank: false },
  ]);

  const module = await Test.createTestingModule({
    providers: [
      GetTalentTreeUseCase,
      { provide: TALENT_TREE_DAO, useValue: mockTalentTreeDao },
      { provide: STAT_REFERENCE_DAO, useValue: mockStatReferenceDao },
    ],
  }).compile();

  return {
    sut: module.get(GetTalentTreeUseCase),
    mockTalentTreeDao,
    mockStatReferenceDao,
    mockTalentTreeNodes,
  };
}

describe('GetTalentTreeUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should return every node of the vocation with its cost, max rank, kind and requires', async () => {
      const { sut, mockTalentTreeDao, mockStatReferenceDao } = await makeSut();

      const result = await sut.execute(Vocation.PALADIN);

      expect(result.vocation).toBe(Vocation.PALADIN);
      expect(result.nodes).toHaveLength(5);
      expect(result.nodes).toContainEqual(
        expect.objectContaining({
          gameKey: 'p_zealot',
          name: 'Zealot',
          kind: 'notable',
          cost: 40,
          maxRank: 1,
          requires: ['p_divine_grace', 'p_crusader'],
        }),
      );

      expect(mockTalentTreeDao.listNodes).toHaveBeenCalledTimes(1);
      expect(mockTalentTreeDao.listNodes).toHaveBeenCalledWith(Vocation.PALADIN);
      expect(mockStatReferenceDao.findTalentEffects).toHaveBeenCalledTimes(1);
    });

    it('should attach each node’s per-rank effects, and none to a node that has no effect', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(Vocation.PALADIN);

      expect(result.nodes.find((node) => node.gameKey === 'p_might')?.effects).toEqual([
        { effectKey: 'atkPct', value: 1.5, isPerRank: true },
      ]);
      expect(result.nodes.find((node) => node.gameKey === 'p_marksman')?.effects).toEqual([]);
    });

    it('should price the whole tree through the domain cost model', async () => {
      const { sut } = await makeSut();

      // 1×(10·11/2) + 2×(5·6/2) + 2 × 3×(4·5/2) + 40 = 55 + 30 + 60 + 40.
      expect((await sut.execute(Vocation.PALADIN)).fullCost).toBe(185);
    });

    it('should report a vocation with no seeded tree as not found', async () => {
      const { sut, mockTalentTreeDao, mockStatReferenceDao } = await makeSut();
      mockTalentTreeDao.listNodes.mockResolvedValue([]);

      await expect(sut.execute(Vocation.MONK)).rejects.toThrow(NotFoundException);
      expect(mockStatReferenceDao.findTalentEffects).not.toHaveBeenCalled();
    });
  });
});
