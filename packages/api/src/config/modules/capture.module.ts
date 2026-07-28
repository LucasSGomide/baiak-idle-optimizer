import { Module } from '@nestjs/common';

import { CAPTURE_REPORT_DAO } from '../../application/dao/capture-report.dao';
import { CAPTURE_DAO } from '../../application/dao/capture.dao';
import { CHARACTER_DAO } from '../../application/dao/character.dao';
import { GetCaptureReportUseCase } from '../../application/read/get-capture-report.use-case';
import { ListCapturesUseCase } from '../../application/read/list-captures.use-case';
import { CAPTURE_STORAGE } from '../../application/storage/capture.storage';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { SnapshotLinkingService } from '../../application/write/snapshot-linking.service';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { CaptureController } from '../../entry-point/http/controller/capture.controller';
import { DrizzleCaptureReportDao } from '../../infrastructure/dao/capture-report.drizzle.dao';
import { DrizzleCaptureDao } from '../../infrastructure/dao/capture.drizzle.dao';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureStorage } from '../../infrastructure/storage/capture.local.storage';

@Module({
  controllers: [CaptureController],
  providers: [
    LoadCaptureUseCase,
    ListCapturesUseCase,
    GetCaptureReportUseCase,
    SnapshotLinkingService,
    { provide: CAPTURE_STORAGE, useClass: LocalCaptureStorage },
    { provide: CAPTURE_DAO, useClass: DrizzleCaptureDao },
    { provide: CAPTURE_REPORT_DAO, useClass: DrizzleCaptureReportDao },
    { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
    // Reference lookup for actor resolution, not aggregate loading — same shape as the snapshot
    // use case reading STAT_REFERENCE_DAO.
    { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
  ],
})
export class CaptureModule {}
