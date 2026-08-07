import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { mockCaptureRepositoryFactory } from '../../domain/repository/capture.repository.mock';
import { CAPTURE_DAO } from '../dao/capture.dao';
import { mockCaptureDaoFactory } from '../dao/capture.dao.mock';
import { DeleteCaptureUseCase } from './delete-capture.use-case';

async function makeSut() {
  const { mockCaptureRepository } = mockCaptureRepositoryFactory();
  const { mockCaptureDao } = mockCaptureDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      DeleteCaptureUseCase,
      { provide: CAPTURE_REPOSITORY, useValue: mockCaptureRepository },
      { provide: CAPTURE_DAO, useValue: mockCaptureDao },
    ],
  }).compile();

  return { sut: module.get(DeleteCaptureUseCase), mockCaptureRepository, mockCaptureDao };
}

describe('DeleteCaptureUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should delete by the natural key the DAO resolved the id to', async () => {
      const { sut, mockCaptureRepository } = await makeSut();

      await sut.execute(7);

      expect(mockCaptureRepository.deleteBySha256).toHaveBeenCalledWith('a'.repeat(64));
    });

    it('should return nothing, branching on no result the repository hands back', async () => {
      const { sut } = await makeSut();

      await expect(sut.execute(7)).resolves.toBeUndefined();
    });

    /**
     * The repository throws when the sha256 matches nothing, and this layer adds no handling — so
     * the 404 is the repository's, unchanged, rather than a boolean the caller has to interpret.
     */
    it('should let the repository’s NotFoundException reach the caller', async () => {
      const { sut, mockCaptureRepository } = await makeSut();
      mockCaptureRepository.deleteBySha256.mockRejectedValue(new NotFoundException('gone'));

      await expect(sut.execute(7)).rejects.toThrow(NotFoundException);
    });

    it('should throw before touching the repository when the id resolves to nothing', async () => {
      const { sut, mockCaptureRepository, mockCaptureDao } = await makeSut();
      mockCaptureDao.findIdentity.mockResolvedValue(undefined);

      await expect(sut.execute(7)).rejects.toThrow(NotFoundException);
      expect(mockCaptureRepository.deleteBySha256).not.toHaveBeenCalled();
    });
  });
});
