import { Inject, Injectable } from '@nestjs/common';

import { CHARACTER_DAO, type CharacterDao, type CharacterReadModel } from '../dao/character.dao';

/** Every character with its latest stored snapshot — the read behind `GET /characters`. */
@Injectable()
export class ListCharactersUseCase {
  constructor(@Inject(CHARACTER_DAO) private readonly characterDao: CharacterDao) {}

  async execute(): Promise<CharacterReadModel[]> {
    return this.characterDao.listWithLatestSnapshot();
  }
}
