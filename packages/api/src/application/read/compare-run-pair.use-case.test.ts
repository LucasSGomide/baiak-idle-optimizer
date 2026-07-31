import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { RUN_PAIR_DAO } from '../dao/run-pair.dao';
import { mockRunPairDaoFactory } from '../dao/run-pair.dao.mock';
import { SEGMENT_DAMAGE_DAO } from '../dao/segment-damage.dao';
import { mockSegmentDamageDaoFactory } from '../dao/segment-damage.dao.mock';
import { CompareRunPairUseCase } from './compare-run-pair.use-case';

async function makeSut() {
  const { mockRunPairDao, mockBeforeSide, mockAfterSide } = mockRunPairDaoFactory();
  const { mockSegmentDamageDao } = mockSegmentDamageDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      CompareRunPairUseCase,
      { provide: RUN_PAIR_DAO, useValue: mockRunPairDao },
      { provide: SEGMENT_DAMAGE_DAO, useValue: mockSegmentDamageDao },
    ],
  }).compile();

  return {
    sut: module.get(CompareRunPairUseCase),
    mockRunPairDao,
    mockSegmentDamageDao,
    mockBeforeSide,
    mockAfterSide,
  };
}

describe('CompareRunPairUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should judge the pair comparable and name the node under test', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute(12, 11);

      expect(result.isComparable).toBe(true);
      expect(result.independentVariable?.gameKey).toBe('p_tactics');
    });

    it('should refuse to compare a capture with itself', async () => {
      const { sut } = await makeSut();

      await expect(sut.execute(11, 11)).rejects.toThrow(BadRequestException);
    });

    it('should raise a NotFoundException when a capture id carries nothing', async () => {
      const { sut, mockRunPairDao } = await makeSut();
      mockRunPairDao.findRunSide.mockResolvedValue(undefined);

      await expect(sut.execute(12, 404)).rejects.toThrow(NotFoundException);
    });

    it('should raise a NotFoundException when a capture has no recorded damage rows', async () => {
      const { sut, mockSegmentDamageDao } = await makeSut();
      mockSegmentDamageDao.findSegmentDamage.mockResolvedValue(undefined);

      await expect(sut.execute(12, 11)).rejects.toThrow(NotFoundException);
    });
  });
});
