import type { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import type { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import type {
  CaptureReportReadModel,
  ReportCharacterReadModel,
  ReportSegmentReadModel,
} from '../dao/capture-report.dao';

export const MS_PER_HOUR = 3_600_000;

/**
 * Every ratio is `null` when its denominator is zero — **never `0`**. A segment with no hits has an
 * unknown crit rate, not a 0% one, and a screen that cannot tell those apart publishes a lie about
 * a character who simply did not fight.
 */
export function ratio(numerator: number, denominator: number): number | null {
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
  name: string | null;
  /** What the file recorded. A `boss_run` has no hunt, so its `huntName` is null by nature. */
  kind: CaptureKind;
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

function withRatios(segment: ReportSegmentReadModel): CaptureReportSegmentType {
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

/**
 * A read model turned into the report every consumer sees.
 *
 * Lives here rather than on `GetCaptureReportUseCase` because the diff read needs exactly the same
 * shape, and a use case never imports another use case (gotcha #4).
 */
export function toCaptureReport(report: CaptureReportReadModel): CaptureReportType {
  return {
    id: report.id,
    name: report.name,
    kind: report.kind,
    huntName: report.huntName,
    startedAt: report.startedAt,
    endedAt: report.endedAt,
    isHeterogeneous: report.isHeterogeneous,
    reason: report.reason,
    heterogeneousAt: report.heterogeneousAt,
    critRateIsDisputed: true,
    segments: report.segments.map(withRatios),
  };
}
