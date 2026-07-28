import { getCaptureControllerDiffMockHandler } from '@/api/generated/captures/captures.msw';
import type { CaptureDiff, CharacterDelta, Delta, SegmentDiff } from '../types/capture-diff.type';

/**
 * `GET /captures/diff` payloads. The deltas are computed by the API now, so these describe what the
 * screen is given rather than the two reports it used to diff itself.
 */

export function aDelta(before: number | null, after: number | null): Delta {
  return {
    before,
    after,
    delta: before === null || after === null ? null : after - before,
  };
}

export function aPaladinDelta(overrides: Partial<CharacterDelta> = {}): CharacterDelta {
  return {
    characterId: 1,
    name: 'Finório',
    presence: 'both',
    damageShare: aDelta(0.75, 0.75),
    critRate: aDelta(0.03, 0.03),
    healShare: aDelta(0, 0),
    damagePerHour: aDelta(1000, 1000),
    ...overrides,
  };
}

export function aDruidDelta(overrides: Partial<CharacterDelta> = {}): CharacterDelta {
  return aPaladinDelta({
    characterId: 2,
    name: 'Nihilus',
    damageShare: aDelta(0.25, 0.25),
    healShare: aDelta(1, 1),
    ...overrides,
  });
}

export function aSegmentDiff(
  segment: SegmentDiff['segment'],
  overrides: Partial<SegmentDiff> = {},
): SegmentDiff {
  return {
    segment,
    xpPerHour: aDelta(100_000, 100_000),
    goldPerHour: aDelta(10_000, 10_000),
    characters: [aPaladinDelta(), aDruidDelta()],
    ...overrides,
  };
}

export function aCaptureDiff(overrides: Partial<CaptureDiff> = {}): CaptureDiff {
  return {
    beforeId: 1,
    afterId: 2,
    warnings: [],
    critRateIsDisputed: true,
    segments: [aSegmentDiff('boss'), aSegmentDiff('trash')],
    ...overrides,
  };
}

/** `GET /captures/diff` returning one payload, through the handler Orval generates. */
export function captureDiffHandler(diff: CaptureDiff) {
  return getCaptureControllerDiffMockHandler(diff);
}
