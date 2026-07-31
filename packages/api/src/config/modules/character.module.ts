import { Module } from '@nestjs/common';

import { CHARACTER_DAO } from '../../application/dao/character.dao';
import { STAT_REFERENCE_DAO } from '../../application/dao/stat-reference.dao';
import { BAIAK_GAME_PORT } from '../../application/port/baiak-game.port';
import { ListCharactersUseCase } from '../../application/read/list-characters.use-case';
import { SnapshotCharactersUseCase } from '../../application/write/snapshot-characters.use-case';
import { CHARACTER_SNAPSHOT_REPOSITORY } from '../../domain/repository/character-snapshot.repository';
import { CharacterController } from '../../entry-point/http/controller/character.controller';
import { BaiakGameHttpAdapter } from '../../infrastructure/adapter/baiak-game.http.adapter';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleStatReferenceDao } from '../../infrastructure/dao/stat-reference.drizzle.dao';
import { DrizzleCharacterSnapshotRepository } from '../../infrastructure/repository/character-snapshot.drizzle.repository';

@Module({
  controllers: [CharacterController],
  providers: [
    SnapshotCharactersUseCase,
    ListCharactersUseCase,
    { provide: BAIAK_GAME_PORT, useClass: BaiakGameHttpAdapter },
    { provide: CHARACTER_SNAPSHOT_REPOSITORY, useClass: DrizzleCharacterSnapshotRepository },
    { provide: STAT_REFERENCE_DAO, useClass: DrizzleStatReferenceDao },
    { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
  ],
  // Recording boundaries snapshot the party (roadmap 34), so `CaptureModule` composes this use
  // case at its start route and inside its window adapter. Exported rather than re-provided: a
  // second instance would be a second `BaiakGameHttpAdapter` and a second reference-DAO graph.
  exports: [SnapshotCharactersUseCase],
})
export class CharacterModule {}
