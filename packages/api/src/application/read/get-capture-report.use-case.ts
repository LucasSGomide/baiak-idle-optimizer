import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { CAPTURE_REPORT_DAO, type CaptureReportDao } from '../dao/capture-report.dao';
import { toCaptureReport, type CaptureReportType } from './capture-report.util';

export type {
  CaptureReportCharacterType,
  CaptureReportSegmentType,
  CaptureReportType,
} from './capture-report.util';

/**
 * The read behind `GET /captures/:id/report` — damage share per character and element, crit rate,
 * heal contribution, sustain, kills and xp/gold per hour, boss beside trash.
 *
 * This is what settles the roadmap's complaint that damage share disagrees with itself across the
 * repo (34.54% / 34.2% / 34.5%): the query becomes the answer, and the restated figures retire.
 */
@Injectable()
export class GetCaptureReportUseCase {
  constructor(@Inject(CAPTURE_REPORT_DAO) private readonly captureReportDao: CaptureReportDao) {}

  async execute(captureId: number): Promise<CaptureReportType> {
    const report = await this.captureReportDao.findReport(captureId);

    if (report === undefined) {
      throw new NotFoundException(`No capture with id ${captureId}`);
    }

    return toCaptureReport(report);
  }
}
