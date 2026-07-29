import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ListCharactersUseCase } from '../../../application/read/list-characters.use-case';
import { SnapshotCharactersUseCase } from '../../../application/write/snapshot-characters.use-case';
import { SnapshotCharactersResponseDto } from '../dto/snapshot-characters-response.dto';
import { CharacterController } from './character.controller';

async function makeSut() {
  const mockListCharactersUseCase = { execute: jest.fn().mockResolvedValue([]) };
  const mockSnapshotCharactersUseCase = {
    execute: jest.fn().mockResolvedValue({ seen: 4, inserted: 3, deduplicated: 1 }),
  };

  const module = await Test.createTestingModule({
    controllers: [CharacterController],
    providers: [
      { provide: ListCharactersUseCase, useValue: mockListCharactersUseCase },
      { provide: SnapshotCharactersUseCase, useValue: mockSnapshotCharactersUseCase },
    ],
  }).compile();

  return { sut: module.get(CharacterController), mockSnapshotCharactersUseCase };
}

describe('CharacterController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('snapshot', () => {
    it('should call the use case once and return its counts mapped onto the DTO', async () => {
      const { sut, mockSnapshotCharactersUseCase } = await makeSut();

      const response = await sut.snapshot();

      expect(mockSnapshotCharactersUseCase.execute).toHaveBeenCalledTimes(1);
      // No arguments and no surrounding work: the CLI and roadmap 04's hooks call the same use case,
      // so anything living in this shell is behaviour they would miss.
      expect(mockSnapshotCharactersUseCase.execute).toHaveBeenCalledWith();
      expect(response).toBeInstanceOf(SnapshotCharactersResponseDto);
      expect({ ...response }).toEqual({ seen: 4, inserted: 3, deduplicated: 1 });
    });

    it('should let the use case failure through untouched, rather than shaping its own error', async () => {
      const { sut, mockSnapshotCharactersUseCase } = await makeSut();
      mockSnapshotCharactersUseCase.execute.mockRejectedValue(
        new UnauthorizedException('Baiak token expired'),
      );

      // Non-negotiable 5: the exception the adapter threw is what the filter shapes.
      await expect(sut.snapshot()).rejects.toThrow(UnauthorizedException);
    });
  });
});
