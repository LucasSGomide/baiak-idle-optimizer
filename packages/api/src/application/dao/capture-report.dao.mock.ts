import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { CaptureSegment } from '../../domain/value-object/capture-segment.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type {
  CaptureReportDao,
  CaptureReportReadModel,
  ReportCharacterReadModel,
  ReportSegmentReadModel,
} from './capture-report.dao';

/** The measured baseline, scaled down: a paladin out-damaging a druid who does the healing. */
function mockPaladin(overrides?: Partial<ReportCharacterReadModel>): ReportCharacterReadModel {
  return {
    characterId: 1,
    name: 'Finório',
    vocation: Vocation.PALADIN,
    damage: 12_929,
    hits: 1894,
    crits: 60,
    kills: 214,
    healingDone: 36,
    healingReceived: 824,
    damageTaken: 3490,
    manaRestored: 0,
    manaDrained: 25,
    elements: [
      {
        element: Element.HOLY,
        damage: 12_929,
        hits: 1894,
        crits: 60,
        kills: 214,
        damageTaken: 0,
        manaDrained: 0,
      },
    ],
    ...overrides,
  };
}

function mockDruid(overrides?: Partial<ReportCharacterReadModel>): ReportCharacterReadModel {
  return {
    characterId: 2,
    name: 'Nihilus',
    vocation: Vocation.DRUID,
    damage: 12_266,
    hits: 2056,
    crits: 40,
    kills: 180,
    healingDone: 824,
    healingReceived: 0,
    damageTaken: 1200,
    manaRestored: 400,
    manaDrained: 0,
    elements: [
      {
        element: Element.ICE,
        damage: 12_266,
        hits: 2056,
        crits: 40,
        kills: 180,
        damageTaken: 0,
        manaDrained: 0,
      },
    ],
    ...overrides,
  };
}

function mockSegment(
  segment: CaptureSegment,
  overrides?: Partial<ReportSegmentReadModel>,
): ReportSegmentReadModel {
  return {
    segment,
    durationMs: 7_380_000,
    xp: 2_280_000,
    gold: 127_000,
    characters: [mockPaladin(), mockDruid()],
    ...overrides,
  };
}

export function mockCaptureReportReadModelFactory(overrides?: Partial<CaptureReportReadModel>): {
  mockCaptureReportReadModel: CaptureReportReadModel;
} {
  return {
    mockCaptureReportReadModel: {
      id: 1,
      name: null,
      kind: CaptureKind.HUNT,
      huntName: 'Glooth Bandit',
      startedAt: new Date('2026-01-01T00:00:00.000Z'),
      endedAt: new Date('2026-01-01T02:03:00.000Z'),
      isHeterogeneous: false,
      reason: null,
      heterogeneousAt: null,
      segments: [
        mockSegment(CaptureSegment.BOSS, { durationMs: 1_180_000 }),
        mockSegment(CaptureSegment.TRASH, { durationMs: 6_200_000 }),
        mockSegment(CaptureSegment.ALL),
      ],
      ...overrides,
    },
  };
}

/** A segment nobody fought in — every denominator zero, which is where null-not-zero is decided. */
export function mockEmptySegmentReportFactory(): {
  mockCaptureReportReadModel: CaptureReportReadModel;
} {
  return mockCaptureReportReadModelFactory({
    segments: [
      mockSegment(CaptureSegment.BOSS, {
        durationMs: 0,
        xp: 0,
        gold: 0,
        characters: [
          mockPaladin({
            damage: 0,
            hits: 0,
            crits: 0,
            kills: 0,
            healingDone: 0,
            elements: [],
          }),
        ],
      }),
    ],
  });
}

export function mockCaptureReportDaoFactory() {
  const { mockCaptureReportReadModel } = mockCaptureReportReadModelFactory();

  const mockCaptureReportDao: jest.Mocked<CaptureReportDao> = {
    findReport: jest.fn().mockResolvedValue(mockCaptureReportReadModel),
  };

  return { mockCaptureReportDao, mockCaptureReportReadModel };
}
