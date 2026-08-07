import type { Capture } from '../../domain/aggregate/capture.aggregate';

/** The operator's summary of what a load wrote, counted off the aggregate that was written. */
export interface CaptureRowCountsType {
  waveCount: number;
  combatEventCount: number;
  castCount: number;
  attackTickCount: number;
  yieldCount: number;
  levelupCount: number;
  memberCount: number;
}

/**
 * What the capture carries, which is what a successful save persisted.
 *
 * These used to be tallies the repository returned, counted as rows went in — a bespoke shape
 * crossing a boundary that takes only aggregates and value objects (roadmap 51). Counting the
 * aggregate instead is what the already-loaded path in `load-capture.use-case.ts` always did.
 *
 * The two numbers can only disagree if the repository dropped something, and a drop there is a bug
 * rather than a fact worth publishing: `report-parity.integration.test.ts` asserts every combatlog
 * entry is attributed, and the repository now warns when one is not.
 *
 * Shared by load and re-load so the two can never report the same capture differently.
 */
export function captureRowCounts(capture: Capture): CaptureRowCountsType {
  return {
    waveCount: capture.waves.length,
    combatEventCount: capture.combatEvents.length,
    castCount: capture.casts.length,
    attackTickCount: capture.attackTicks.length,
    yieldCount: capture.yields.length,
    levelupCount: capture.levelups.length,
    memberCount: capture.roster?.members.length ?? 0,
  };
}
