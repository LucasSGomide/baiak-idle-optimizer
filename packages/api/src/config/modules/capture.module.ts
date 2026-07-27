import { Module } from '@nestjs/common';

import { CAPTURE_STORAGE } from '../../application/storage/capture.storage';
import { LoadCaptureUseCase } from '../../application/write/load-capture.use-case';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureStorage } from '../../infrastructure/storage/capture.local.storage';

@Module({
  providers: [
    LoadCaptureUseCase,
    { provide: CAPTURE_STORAGE, useClass: LocalCaptureStorage },
    { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
  ],
})
export class CaptureModule {}
