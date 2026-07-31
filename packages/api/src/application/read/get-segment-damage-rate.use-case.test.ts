import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { SEGMENT_DAMAGE_DAO } from '../dao/segment-damage.dao';
import { mockSegmentDamageDaoFactory } from '../dao/segment-damage.dao.mock';
import { GetSegmentDamageRateUseCase } from './get-segment-damage-rate.use-case';

async function makeSut() {
  const { mockSegmentDamageDao, mockSegmentDamageReadModel } = mockSegmentDamageDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      GetSegmentDamageRateUseCase,
      { provide: SEGMENT_DAMAGE_DAO, useValue: mockSegmentDamageDao },
    ],
  }).compile();

  return {
    sut: module.get(GetSegmentDamageRateUseCase),
    mockSegmentDamageDao,
    mockSegmentDamageReadModel,
  };
}

describe('GetSegmentDamageRateUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should delegate to the DAO and return a rate per character', async () => {
      const { sut, mockSegmentDamageDao } = await makeSut();

      const result = await sut.execute(11);

      expect(mockSegmentDamageDao.findSegmentDamage).toHaveBeenCalledWith(11);
      expect(result.captureId).toBe(11);
      expect(result.characters).toHaveLength(2);
    });

    it('should raise a NotFoundException for a capture that does not exist', async () => {
      const { sut, mockSegmentDamageDao } = await makeSut();
      mockSegmentDamageDao.findSegmentDamage.mockResolvedValue(undefined);

      await expect(sut.execute(404)).rejects.toThrow(NotFoundException);
    });
  });
});
