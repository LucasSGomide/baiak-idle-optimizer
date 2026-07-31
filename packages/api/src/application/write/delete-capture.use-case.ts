import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';

import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CAPTURE_DAO, type CaptureDao } from '../dao/capture.dao';

/**
 * Removes a spoiled run — the operator walked away, the party wiped, the wrong build was loaded.
 * Left in place, such a run silently pollutes every average built over it (roadmap 05's analytics
 * and roadmap 32's A/B comparisons both aggregate over whatever rows exist).
 *
 * The delete is hard and the cascades take the capture's whole subtree with it; the character
 * snapshots it referenced survive, because a snapshot records a build and outlives any one run.
 *
 * The route addresses the capture by id and the repository takes its natural key, so the DAO
 * resolves one to the other; a capture the DAO does not know is the 404.
 */
@Injectable()
export class DeleteCaptureUseCase {
  private readonly logger = new Logger(DeleteCaptureUseCase.name);

  constructor(
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    @Inject(CAPTURE_DAO) private readonly captureDao: CaptureDao,
  ) {}

  async execute(captureId: number): Promise<void> {
    const identity = await this.captureDao.findIdentity(captureId);

    if (identity === undefined) {
      throw new NotFoundException(`No capture carries id ${captureId}`);
    }

    await this.repository.deleteBySha256(identity.fileSha256);

    // Irreversible and cascading to tens of thousands of rows, so it leaves a trace of itself.
    this.logger.log('Capture deleted', { captureId, fileSha256: identity.fileSha256 });
  }
}
