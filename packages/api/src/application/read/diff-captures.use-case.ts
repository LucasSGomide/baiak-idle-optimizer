import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import { CAPTURE_REPORT_DAO, type CaptureReportDao } from '../dao/capture-report.dao';
import { diffCaptureReports, type CaptureDiffType } from './capture-diff.util';
import { toCaptureReport } from './capture-report.util';

export type {
  CaptureDiffType,
  CharacterDeltaType,
  DeltaType,
  SegmentDiffType,
} from './capture-diff.util';

/**
 * The read behind `GET /captures/diff` — what moved between two captures.
 *
 * It reads the same DAO the single-capture report does, twice, and shapes both through
 * `toCaptureReport` so the diff is taken over exactly the numbers the report screen shows. It does
 * not call `GetCaptureReportUseCase`: a use case never imports another (gotcha #4).
 */
@Injectable()
export class DiffCapturesUseCase {
  constructor(@Inject(CAPTURE_REPORT_DAO) private readonly captureReportDao: CaptureReportDao) {}

  async execute(beforeId: number, afterId: number): Promise<CaptureDiffType> {
    if (beforeId === afterId) {
      throw new BadRequestException('A capture cannot be diffed against itself');
    }

    const [before, after] = await Promise.all([
      this.captureReportDao.findReport(beforeId),
      this.captureReportDao.findReport(afterId),
    ]);

    // Named individually: "one of them is missing" sends the caller looking at both.
    if (before === undefined) {
      throw new NotFoundException(`No capture with id ${beforeId}`);
    }

    if (after === undefined) {
      throw new NotFoundException(`No capture with id ${afterId}`);
    }

    return diffCaptureReports(toCaptureReport(before), toCaptureReport(after));
  }
}
