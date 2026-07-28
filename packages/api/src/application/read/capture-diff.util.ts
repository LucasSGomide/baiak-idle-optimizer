import { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import { CharacterPresence } from './character-presence.enum';
import {
  MS_PER_HOUR,
  type CaptureReportCharacterType,
  type CaptureReportSegmentType,
  type CaptureReportType,
} from './capture-report.util';

/**
 * What moved between two captures. A single capture says what happened; a diff says what changed,
 * which is how a respec, a gear swap or an imbuement is actually judged.
 *
 * These rules used to live in `packages/web`. They are rule-shaped — presence classification,
 * per-hour normalisation, a mismatch threshold, a null-versus-zero rule — and the CLI and the
 * reports want the same answers, so they belong here (CLAUDE.md non-negotiable 9).
 */

/** A duration mismatch beyond this makes raw totals meaningless and rare procs noisy. */
export const DURATION_MISMATCH_THRESHOLD = 0.25;

export interface DeltaType {
  before: number | null;
  after: number | null;
  /** Null when either side is unknown — never a delta measured against a zero that isn't there. */
  delta: number | null;
}

export interface CharacterDeltaType {
  characterId: number;
  name: string;
  presence: CharacterPresence;
  damageShare: DeltaType;
  critRate: DeltaType;
  healShare: DeltaType;
  /** A rate, not a total: two captures of different length have incomparable damage sums. */
  damagePerHour: DeltaType;
}

export interface SegmentDiffType {
  segment: CaptureSegment;
  xpPerHour: DeltaType;
  goldPerHour: DeltaType;
  characters: CharacterDeltaType[];
}

export interface CaptureDiffType {
  beforeId: number;
  afterId: number;
  /** Mandatory and prominent — a misleading diff is worse than no diff. */
  warnings: string[];
  critRateIsDisputed: boolean;
  segments: SegmentDiffType[];
}

function delta(before: number | null, after: number | null): DeltaType {
  return {
    before,
    after,
    delta: before === null || after === null ? null : after - before,
  };
}

function perHour(value: number, durationMs: number): number | null {
  return durationMs === 0 ? null : value / (durationMs / MS_PER_HOUR);
}

function segmentOf(
  report: CaptureReportType,
  segment: CaptureSegment,
): CaptureReportSegmentType | undefined {
  return report.segments.find((each) => each.segment === segment);
}

function characterDelta(
  characterId: number,
  before: CaptureReportCharacterType | undefined,
  after: CaptureReportCharacterType | undefined,
  beforeDurationMs: number,
  afterDurationMs: number,
): CharacterDeltaType {
  // Present on one side only is **added or removed**, not a delta against zero: a character who was
  // not in the party did not deal zero damage, they were not measured. Both sides are still shown,
  // but the delta itself stays unknown.
  const presence: CharacterPresence =
    before === undefined
      ? CharacterPresence.ADDED
      : after === undefined
        ? CharacterPresence.REMOVED
        : CharacterPresence.BOTH;

  const paired = (beforeValue: number | null, afterValue: number | null): DeltaType =>
    presence === CharacterPresence.BOTH
      ? delta(beforeValue, afterValue)
      : { before: beforeValue, after: afterValue, delta: null };

  return {
    characterId,
    name: after?.name ?? before?.name ?? 'unknown',
    presence,
    damageShare: paired(before?.damageShare ?? null, after?.damageShare ?? null),
    critRate: paired(before?.critRate ?? null, after?.critRate ?? null),
    healShare: paired(before?.healShare ?? null, after?.healShare ?? null),
    damagePerHour: paired(
      before === undefined ? null : perHour(before.damage, beforeDurationMs),
      after === undefined ? null : perHour(after.damage, afterDurationMs),
    ),
  };
}

function diffSegment(
  segment: CaptureSegment,
  before: CaptureReportType,
  after: CaptureReportType,
): SegmentDiffType {
  // Boss compares to boss and trash to trash. Diffing one capture's boss against another's blended
  // total would be the same averaging error the report refuses to make.
  const beforeSegment = segmentOf(before, segment);
  const afterSegment = segmentOf(after, segment);
  const beforeDurationMs = beforeSegment?.durationMs ?? 0;
  const afterDurationMs = afterSegment?.durationMs ?? 0;

  const beforeByCharacter = new Map(
    (beforeSegment?.characters ?? []).map((each) => [each.characterId, each]),
  );
  const afterByCharacter = new Map(
    (afterSegment?.characters ?? []).map((each) => [each.characterId, each]),
  );
  const characterIds = [...new Set([...beforeByCharacter.keys(), ...afterByCharacter.keys()])];

  return {
    segment,
    xpPerHour: delta(beforeSegment?.xpPerHour ?? null, afterSegment?.xpPerHour ?? null),
    goldPerHour: delta(beforeSegment?.goldPerHour ?? null, afterSegment?.goldPerHour ?? null),
    characters: characterIds.map((characterId) =>
      characterDelta(
        characterId,
        beforeByCharacter.get(characterId),
        afterByCharacter.get(characterId),
        beforeDurationMs,
        afterDurationMs,
      ),
    ),
  };
}

function rosterOf(report: CaptureReportType): string[] {
  const all = segmentOf(report, CaptureSegment.ALL);

  return [...(all?.characters ?? []).map((each) => each.name)].sort((left, right) =>
    left.localeCompare(right),
  );
}

/** Mirrors `report.py`'s `comparability_warnings()`, checked rather than merely stated. */
export function comparabilityWarnings(
  before: CaptureReportType,
  after: CaptureReportType,
): string[] {
  const warnings: string[] = [];

  for (const [label, report] of [
    ['Before', before],
    ['After', after],
  ] as const) {
    if (report.isHeterogeneous) {
      warnings.push(
        `${label} capture is flagged: its party state changed mid-run, so its numbers are not one configuration.`,
      );
    }
  }

  if (before.huntName !== after.huntName) {
    warnings.push(
      `Different hunts — ${before.huntName ?? 'unknown'} vs ${after.huntName ?? 'unknown'}. ` +
        'Mob HP and resistances differ, so these numbers are not comparable.',
    );
  }

  const beforeRoster = rosterOf(before);
  const afterRoster = rosterOf(after);

  if (beforeRoster.join('|') !== afterRoster.join('|')) {
    warnings.push(
      `Different party — ${beforeRoster.join(', ') || 'nobody'} vs ${afterRoster.join(', ') || 'nobody'}. ` +
        'Damage share is a share of whoever was there.',
    );
  }

  const beforeDuration = segmentOf(before, CaptureSegment.ALL)?.durationMs ?? 0;
  const afterDuration = segmentOf(after, CaptureSegment.ALL)?.durationMs ?? 0;

  if (
    beforeDuration > 0 &&
    Math.abs(afterDuration - beforeDuration) / beforeDuration > DURATION_MISMATCH_THRESHOLD
  ) {
    warnings.push(
      'Window lengths differ by more than 25%. Rare procs in the shorter capture are noisy.',
    );
  }

  return warnings;
}

export function diffCaptureReports(
  before: CaptureReportType,
  after: CaptureReportType,
): CaptureDiffType {
  return {
    beforeId: before.id,
    afterId: after.id,
    warnings: comparabilityWarnings(before, after),
    // A delta of a disputed rate is still disputed — the caveat does not drop because the number
    // is now a difference.
    critRateIsDisputed: before.critRateIsDisputed || after.critRateIsDisputed,
    segments: [CaptureSegment.BOSS, CaptureSegment.TRASH].map((segment) =>
      diffSegment(segment, before, after),
    ),
  };
}
