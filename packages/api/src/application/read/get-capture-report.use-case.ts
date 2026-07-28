import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import type { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import {
  CAPTURE_REPORT_DAO,
  type CaptureReportDao,
  type ReportCharacterReadModel,
  type ReportSegmentReadModel,
} from '../dao/capture-report.dao';

const MS_PER_HOUR = 3_600_000;

/**
 * Every ratio is `null` when its denominator is zero — **never `0`**. A segment with no hits has an
 * unknown crit rate, not a 0% one, and a screen that cannot tell those apart publishes a lie about
 * a character who simply did not fight.
 */
function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

export interface CaptureReportCharacterType extends ReportCharacterReadModel {
  /** This character's share of the segment's party damage. */
  damageShare: number | null;
  critRate: number | null;
  /** This character's share of the segment's party healing — the druid question, quantified. */
  healShare: number | null;
}

export interface CaptureReportSegmentType {
  segment: CaptureSegment;
  durationMs: number;
  xp: number;
  gold: number;
  xpPerHour: number | null;
  goldPerHour: number | null;
  characters: CaptureReportCharacterType[];
}

export interface CaptureReportType {
  id: number;
  huntName: string | null;
  startedAt: Date;
  endedAt: Date | null;
  isHeterogeneous: boolean;
  reason: HeterogeneityReason | null;
  heterogeneousAt: Date | null;
  /**
   * Always true, and deliberately a field rather than a comment: the game's bonuses panel disagrees
   * with the measured 3.19% crit rate (roadmap 05 blocker). The API reports what was measured and
   * marks it disputed — it does not pick a side, and no consumer may publish a crit figure bare.
   */
  critRateIsDisputed: boolean;
  segments: CaptureReportSegmentType[];
}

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

    return {
      id: report.id,
      huntName: report.huntName,
      startedAt: report.startedAt,
      endedAt: report.endedAt,
      isHeterogeneous: report.isHeterogeneous,
      reason: report.reason,
      heterogeneousAt: report.heterogeneousAt,
      critRateIsDisputed: true,
      segments: report.segments.map((segment) => this.withRatios(segment)),
    };
  }

  private withRatios(segment: ReportSegmentReadModel): CaptureReportSegmentType {
    const partyDamage = segment.characters.reduce((total, each) => total + each.damage, 0);
    const partyHealing = segment.characters.reduce((total, each) => total + each.healingDone, 0);
    const hours = segment.durationMs / MS_PER_HOUR;

    return {
      segment: segment.segment,
      durationMs: segment.durationMs,
      xp: segment.xp,
      gold: segment.gold,
      xpPerHour: ratio(segment.xp, hours),
      goldPerHour: ratio(segment.gold, hours),
      characters: segment.characters.map((character) => ({
        ...character,
        damageShare: ratio(character.damage, partyDamage),
        critRate: ratio(character.crits, character.hits),
        healShare: ratio(character.healingDone, partyHealing),
      })),
    };
  }
}
