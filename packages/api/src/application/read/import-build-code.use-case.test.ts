import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { BuildCode } from '../../domain/value-object/build-code.vo';
import { FULL_UNLOCK_LEVEL } from '../../domain/value-object/talent-tree.vo';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { TALENT_TREE_DAO } from '../dao/talent-tree.dao';
import { mockTalentTreeDaoFactory } from '../dao/talent-tree.dao.mock';
import { ImportBuildCodeUseCase } from './import-build-code.use-case';

async function makeSut() {
  const { mockTalentTreeDao, mockTalentTreeNodes } = mockTalentTreeDaoFactory();

  const module = await Test.createTestingModule({
    providers: [ImportBuildCodeUseCase, { provide: TALENT_TREE_DAO, useValue: mockTalentTreeDao }],
  }).compile();

  return { sut: module.get(ImportBuildCodeUseCase), mockTalentTreeDao, mockTalentTreeNodes };
}

describe('ImportBuildCodeUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should return a plain read model rather than the value object itself', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute('BT1-P100-1');

      // The controller and its mapper only ever see this shape — nothing downstream can reach into
      // `BuildCode` or re-derive a payload from it.
      expect(result).not.toBeInstanceOf(BuildCode);
      expect(Object.keys(result).sort()).toEqual(['budget', 'level', 'ranks', 'vocation']);
      expect(result.vocation).toBe(Vocation.PALADIN);
      expect(result.level).toBe(100);
    });

    it('should load the tree named by the code, with no vocation passed in', async () => {
      const { sut, mockTalentTreeDao } = await makeSut();

      await sut.execute('BT1-P100-1');

      expect(mockTalentTreeDao.listNodes).toHaveBeenCalledWith(Vocation.PALADIN);
    });

    it('should resolve a full-unlock level through the tree rather than as a number', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute('BT1-PF-1');

      expect(result.level).toBe(FULL_UNLOCK_LEVEL);
      // The whole tree's cost, which only the tree knows — not a level.
      expect(result.budget).toBeGreaterThan(1);
    });

    it('should reject a malformed code before any query runs', async () => {
      const { sut, mockTalentTreeDao } = await makeSut();

      await expect(sut.execute('not-a-code')).rejects.toThrow(BadRequestException);
      expect(mockTalentTreeDao.listNodes).not.toHaveBeenCalled();
    });

    it('should reject an over-max rank digit rather than clamping it', async () => {
      const { sut } = await makeSut();

      // `F` is 15; nothing in any tree allows more than 10.
      await expect(sut.execute('BT1-P100-F')).rejects.toThrow(BadRequestException);
    });

    it('should report an unseeded vocation as not found rather than as a bad code', async () => {
      const { sut, mockTalentTreeDao } = await makeSut();
      mockTalentTreeDao.listNodes.mockResolvedValue([]);

      await expect(sut.execute('BT1-P100-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('the layer boundary', () => {
    it('should keep the controller out of the value object', () => {
      const controller = readFileSync(
        join(__dirname, '../../entry-point/http/controller/talent.controller.ts'),
        'utf8',
      );

      // The controller validates, delegates and maps. Parsing a code there would put a domain rule
      // in the entry point (architecture-api.md, the canonical request flow). The use-case and DTO
      // class names legitimately contain "BuildCode", so this checks the import, not the substring.
      expect(controller).not.toMatch(/from '.*build-code\.vo'/);
      expect(controller).not.toMatch(/BuildCode\.(parse|fromAllocation)/);
    });
  });
});
