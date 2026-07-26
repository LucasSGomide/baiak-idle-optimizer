import { Module } from '@nestjs/common';

import { CHARACTER_DAO } from '../../application/dao/character.dao';
import { STAT_REFERENCE_DAO } from '../../application/dao/stat-reference.dao';
import { BAIAK_GAME_CLIENT } from '../../application/client/baiak-game.client';
import { ListCharactersUseCase } from '../../application/read/list-characters.use-case';
import { SnapshotCharactersUseCase } from '../../application/write/snapshot-characters.use-case';
import { StatFlatteningService } from '../../application/write/stat-flattening.service';
import { CHARACTER_SNAPSHOT_REPOSITORY } from '../../domain/repository/character-snapshot.repository';
import { CharacterController } from '../../entry-point/http/controller/character.controller';
import { BaiakGameHttpClient } from '../../infrastructure/client/baiak-game.http.client';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleStatReferenceDao } from '../../infrastructure/dao/stat-reference.drizzle.dao';
import { DrizzleCharacterSnapshotRepository } from '../../infrastructure/repository/character-snapshot.drizzle.repository';

@Module({
  controllers: [CharacterController],
  providers: [
    SnapshotCharactersUseCase,
    ListCharactersUseCase,
    StatFlatteningService,
    { provide: BAIAK_GAME_CLIENT, useClass: BaiakGameHttpClient },
    { provide: CHARACTER_SNAPSHOT_REPOSITORY, useClass: DrizzleCharacterSnapshotRepository },
    { provide: STAT_REFERENCE_DAO, useClass: DrizzleStatReferenceDao },
    { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
  ],
})
export class CharacterModule {}
