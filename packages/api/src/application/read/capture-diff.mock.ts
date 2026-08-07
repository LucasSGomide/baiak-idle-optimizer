import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type {
  CaptureReportCharacterType,
  CaptureReportSegmentType,
  CaptureReportType,
} from './capture-report.util';

/**
 * Already-shaped reports — the diff takes ratios that `toCaptureReport` has computed, so these
 * build that shape directly rather than replaying the ratio maths a second time.
 */

export function aPaladin(
  overrides: Partial<CaptureReportCharacterType> = {},
): CaptureReportCharacterType {
  return {
    characterId: 1,
    name: 'Finório',
    vocation: Vocation.PALADIN,
    damage: 1000,
    hits: 100,
    crits: 5,
    kills: 10,
    healingDone: 0,
    healingReceived: 200,
    damageTaken: 300,
    manaRestored: 0,
    manaDrained: 0,
    elements: [],
    damageShare: 0.5,
    critRate: 0.05,
    healShare: 0,
    ...overrides,
  };
}

export function aDruid(
  overrides: Partial<CaptureReportCharacterType> = {},
): CaptureReportCharacterType {
  return aPaladin({
    characterId: 2,
    name: 'Nihilus',
    vocation: Vocation.DRUID,
    healingDone: 500,
    healShare: 1,
    ...overrides,
  });
}

export function aSegment(
  segment: CaptureSegment,
  overrides: Partial<CaptureReportSegmentType> = {},
): CaptureReportSegmentType {
  return {
    segment,
    durationMs: 3_600_000,
    xp: 1000,
    gold: 100,
    xpPerHour: 1000,
    goldPerHour: 100,
    characters: [],
    ...overrides,
  };
}

export function aCaptureReport(overrides: Partial<CaptureReportType> = {}): CaptureReportType {
  return {
    id: 1,
    name: null,
    kind: CaptureKind.HUNT,
    huntName: 'glooth bandit',
    startedAt: new Date('2026-01-01T12:00:00.000Z'),
    endedAt: new Date('2026-01-01T13:00:00.000Z'),
    isHeterogeneous: false,
    reason: null,
    heterogeneousAt: null,
    critRateIsDisputed: true,
    segments: [
      aSegment(CaptureSegment.BOSS),
      aSegment(CaptureSegment.TRASH),
      aSegment(CaptureSegment.ALL),
    ],
    ...overrides,
  };
}
