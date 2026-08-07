import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';
import type { CaptureDao, CaptureListItemReadModel } from './capture.dao';

const defaultCaptureListItemReadModel: CaptureListItemReadModel = {
  id: 1,
  name: null,
  kind: CaptureKind.HUNT,
  huntName: 'any-hunt',
  startedAt: new Date('2026-01-01T00:00:00.000Z'),
  endedAt: new Date('2026-01-01T02:03:00.000Z'),
  isHeterogeneous: false,
  reason: null,
  heterogeneousAt: null,
  partyLevelRange: { min: 118, max: 120 },
  userscriptVersion: '2.7.0',
};

export function mockCaptureListItemReadModelFactory(
  overrides?: Partial<CaptureListItemReadModel>,
): { mockCaptureListItemReadModel: CaptureListItemReadModel } {
  return {
    mockCaptureListItemReadModel: { ...defaultCaptureListItemReadModel, ...overrides },
  };
}

/** A capture the party levelled up during — the flagged shape the list has to warn about. */
export function mockFlaggedCaptureListItemReadModelFactory(): {
  mockCaptureListItemReadModel: CaptureListItemReadModel;
} {
  return mockCaptureListItemReadModelFactory({
    id: 2,
    isHeterogeneous: true,
    reason: HeterogeneityReason.LEVELUP,
    heterogeneousAt: new Date('2026-01-01T01:22:00.000Z'),
  });
}

export function mockCaptureDaoFactory() {
  const { mockCaptureListItemReadModel } = mockCaptureListItemReadModelFactory();

  const mockCaptureDao: jest.Mocked<CaptureDao> = {
    listCaptures: jest.fn().mockResolvedValue([mockCaptureListItemReadModel]),
    findIdentity: jest.fn().mockResolvedValue({ fileSha256: 'a'.repeat(64) }),
  };

  return { mockCaptureDao, mockCaptureListItemReadModel };
}
