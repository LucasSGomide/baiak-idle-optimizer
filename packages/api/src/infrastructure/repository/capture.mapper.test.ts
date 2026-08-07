import { Capture } from '../../domain/aggregate/capture.aggregate';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { toCapture, toCaptureValues, type CaptureRowType } from './capture.mapper';

const START = new Date('2026-01-01T00:00:00.000Z');

function mockCapture(kind: CaptureKind): Capture {
  return Capture.create({
    fileSha256: 'a'.repeat(64),
    kind,
    name: 'Rupture - 1',
    filePath: '/any-capture-root/aaaa.ndjson',
    userscriptVersion: '1.3.0',
    recorderFxDrop: undefined,
    huntGameKey: 'glooth-cave',
    huntName: 'Cobras',
    startedAt: START,
    endedAt: new Date('2026-01-01T00:08:23.000Z'),
    waves: [],
  });
}

function mockRow(overrides?: Partial<CaptureRowType>): CaptureRowType {
  return {
    fileSha256: 'a'.repeat(64),
    kind: CaptureKind.HUNT,
    name: 'Rupture - 1',
    filePath: '/any-capture-root/aaaa.ndjson',
    userscriptVersion: '1.3.0',
    recorderFxDrop: null,
    startedAt: START,
    endedAt: null,
    ...overrides,
  };
}

describe('capture.mapper', () => {
  describe('toCaptureValues', () => {
    it('should carry the kind onto the row values', () => {
      expect(toCaptureValues(mockCapture(CaptureKind.BOSS_RUN)).kind).toBe(CaptureKind.BOSS_RUN);
      expect(toCaptureValues(mockCapture(CaptureKind.HUNT)).kind).toBe(CaptureKind.HUNT);
    });

    it('should carry no hunt for a boss run, because the aggregate holds none', () => {
      // The row's `hunt_id` is resolved by the repository from these two, so a boss run reaching
      // here with a hunt name would be enough to persist the wrong one (gotcha #3 — the mapper is
      // the only place that knows both shapes).
      const source = mockCapture(CaptureKind.BOSS_RUN);

      expect(source.huntGameKey).toBeUndefined();
      expect(source.huntName).toBeUndefined();
    });
  });

  describe('toCapture', () => {
    it('should rebuild a boss run from its row without its hunt row', () => {
      const rebuilt = toCapture(mockRow({ kind: CaptureKind.BOSS_RUN }), null, []);

      expect(rebuilt.kind).toBe(CaptureKind.BOSS_RUN);
      expect(rebuilt.huntName).toBeUndefined();
    });

    it('should rebuild a hunt capture with the hunt row it joined', () => {
      const rebuilt = toCapture(mockRow(), { gameKey: 'glooth-cave', name: 'Glooth Bandit' }, []);

      expect(rebuilt.kind).toBe(CaptureKind.HUNT);
      expect(rebuilt.huntGameKey).toBe('glooth-cave');
      expect(rebuilt.huntName).toBe('Glooth Bandit');
    });
  });
});
