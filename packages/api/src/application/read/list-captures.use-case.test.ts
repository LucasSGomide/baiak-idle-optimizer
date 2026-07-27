import { Test } from '@nestjs/testing';

import { CAPTURE_DAO } from '../dao/capture.dao';
import { mockCaptureDaoFactory } from '../dao/capture.dao.mock';
import { ListCapturesUseCase } from './list-captures.use-case';

async function makeSut() {
  const { mockCaptureDao } = mockCaptureDaoFactory();

  const module = await Test.createTestingModule({
    providers: [ListCapturesUseCase, { provide: CAPTURE_DAO, useValue: mockCaptureDao }],
  }).compile();

  const sut = module.get(ListCapturesUseCase);

  return { sut, mockCaptureDao };
}

describe('ListCapturesUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should return the read models from the DAO', async () => {
      const { sut, mockCaptureDao } = await makeSut();

      const result = await sut.execute();

      expect(mockCaptureDao.listCaptures).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
      expect(result[0]?.partyLevelRange).toEqual({ min: 118, max: 120 });
    });
  });
});
