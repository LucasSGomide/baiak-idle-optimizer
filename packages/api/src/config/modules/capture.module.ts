import { Module } from '@nestjs/common';

import { CHARACTER_DAO } from '../../application/dao/character.dao';
import { CAPTURE_STORAGE } from '../../application/storage/capture.storage';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { SnapshotLinkingService } from '../../application/write/snapshot-linking.service';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureStorage } from '../../infrastructure/storage/capture.local.storage';

@Module({
  providers: [
    LoadCaptureUseCase,
    SnapshotLinkingService,
    { provide: CAPTURE_STORAGE, useClass: LocalCaptureStorage },
    { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
    // Reference lookup for actor resolution, not aggregate loading — same shape as the snapshot
    // use case reading STAT_REFERENCE_DAO.
    { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
  ],
})
export class CaptureModule {}
