import { Test } from '@nestjs/testing';

import { CHARACTER_DAO } from '../dao/character.dao';
import { mockCharacterDaoFactory } from '../dao/character.dao.mock';
import { ListCharactersUseCase } from './list-characters.use-case';

async function makeSut() {
  const { mockCharacterDao } = mockCharacterDaoFactory();

  const module = await Test.createTestingModule({
    providers: [ListCharactersUseCase, { provide: CHARACTER_DAO, useValue: mockCharacterDao }],
  }).compile();

  const sut = module.get(ListCharactersUseCase);

  return { sut, mockCharacterDao };
}

describe('ListCharactersUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should return the read models from the DAO', async () => {
      const { sut, mockCharacterDao } = await makeSut();

      const result = await sut.execute();

      expect(mockCharacterDao.listWithLatestSnapshot).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
      expect(result[0]?.gameId).toBe('any-game-id');
    });
  });
});
