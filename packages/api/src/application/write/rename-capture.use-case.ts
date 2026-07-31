import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import {
  CAPTURE_REPOSITORY,
  type CaptureRepository,
} from '../../domain/repository/capture.repository';
import { CAPTURE_DAO, type CaptureDao } from '../dao/capture.dao';

/**
 * Relabels a capture after the fact — the moment a run's meaning is usually clear, once the numbers
 * are in and the operator can see which of two structurally identical hunts carried the respec.
 *
 * A blank name clears the label back to null rather than storing an empty string, so "unnamed" has
 * exactly one representation on the row.
 *
 * The route addresses the capture by id and the repository takes its natural key, so the DAO
 * resolves one to the other; a capture the DAO does not know is the 404.
 */
@Injectable()
export class RenameCaptureUseCase {
  constructor(
    @Inject(CAPTURE_REPOSITORY) private readonly repository: CaptureRepository,
    @Inject(CAPTURE_DAO) private readonly captureDao: CaptureDao,
  ) {}

  async execute(captureId: number, name: string | null): Promise<void> {
    const identity = await this.captureDao.findIdentity(captureId);

    if (identity === undefined) {
      throw new NotFoundException(`No capture carries id ${captureId}`);
    }

    const trimmed = name?.trim() ?? '';
    await this.repository.rename(identity.fileSha256, trimmed === '' ? null : trimmed);
  }
}
