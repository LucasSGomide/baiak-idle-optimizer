import type {
  CaptureReport,
  ReportCharacter,
  ReportElement,
  ReportSegment,
  ReportSegmentName,
} from '../types/capture-report.type';

/**
 * Builders for `GET /captures/:id/report`, typed as the generated contract so a change to the API
 * breaks the fixtures at compile time. The magnitudes are the measured baseline scaled down —
 * a paladin who deals and a druid who heals.
 */

export function anElement(overrides: Partial<ReportElement> = {}): ReportElement {
  return {
    element: 'holy',
    damage: 3000,
    hits: 100,
    crits: 3,
    kills: 10,
    damageTaken: 0,
    manaDrained: 0,
    ...overrides,
  };
}

export function aPaladin(overrides: Partial<ReportCharacter> = {}): ReportCharacter {
  return {
    characterId: 1,
    name: 'Finório',
    vocation: 'paladin',
    damage: 3000,
    hits: 100,
    crits: 3,
    kills: 10,
    healingDone: 0,
    healingReceived: 800,
    damageTaken: 1200,
    manaRestored: 0,
    manaDrained: 25,
    damageShare: 0.75,
    critRate: 0.03,
    healShare: 0,
    elements: [anElement()],
    ...overrides,
  };
}

export function aDruid(overrides: Partial<ReportCharacter> = {}): ReportCharacter {
  return {
    characterId: 2,
    name: 'Nihilus',
    vocation: 'druid',
    damage: 1000,
    hits: 50,
    crits: 1,
    kills: 4,
    healingDone: 800,
    healingReceived: 0,
    damageTaken: 0,
    manaRestored: 4000,
    manaDrained: 0,
    damageShare: 0.25,
    critRate: 0.02,
    healShare: 1,
    elements: [anElement({ element: 'ice', damage: 1000, hits: 50, crits: 1, kills: 4 })],
    ...overrides,
  };
}

export function aSegment(
  segment: ReportSegmentName,
  overrides: Partial<ReportSegment> = {},
): ReportSegment {
  return {
    segment,
    durationMs: 3_600_000,
    xp: 1_000_000,
    gold: 100_000,
    xpPerHour: 1_000_000,
    goldPerHour: 100_000,
    characters: [aPaladin(), aDruid()],
    ...overrides,
  };
}

export function aCaptureReport(overrides: Partial<CaptureReport> = {}): CaptureReport {
  return {
    id: 1,
    name: null,
    kind: 'hunt',
    huntName: 'Troll Cave',
    startedAt: '2026-01-01T12:00:00.000Z',
    endedAt: '2026-01-01T13:58:00.000Z',
    isHeterogeneous: false,
    reason: null,
    heterogeneousAt: null,
    critRateIsDisputed: true,
    segments: [
      aSegment('boss', { durationMs: 900_000, xp: 250_000, xpPerHour: 1_000_000 }),
      aSegment('trash', { durationMs: 2_700_000, xp: 750_000, xpPerHour: 1_000_000 }),
      aSegment('all'),
    ],
    ...overrides,
  };
}

/** A segment nobody fought in — every ratio unknown, which must not render as 0%. */
export function anEmptySegment(segment: ReportSegmentName): ReportSegment {
  return aSegment(segment, {
    durationMs: 0,
    xp: 0,
    gold: 0,
    xpPerHour: null,
    goldPerHour: null,
    characters: [
      aPaladin({
        damage: 0,
        hits: 0,
        crits: 0,
        kills: 0,
        healingDone: 0,
        damageShare: null,
        critRate: null,
        healShare: null,
        elements: [],
      }),
    ],
  });
}
