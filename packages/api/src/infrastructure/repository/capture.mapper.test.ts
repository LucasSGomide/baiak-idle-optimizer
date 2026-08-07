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
    id: 1,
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
    it('should rebuild a capture carrying the row id, so a read is identified like a write', () => {
      const rebuilt = toCapture(mockRow({ id: 77 }), null, []);

      expect(rebuilt.id).toBe(77);
    });

    it('should rebuild a boss run from its row without its hunt row', () => {
      const rebuilt = toCapture(mockRow({ kind: CaptureKind.BOSS_RUN }), null, []);

      expect(rebuilt.kind).toBe(CaptureKind.BOSS_RUN);
      expect(rebuilt.huntName).toBeUndefined();
    });

    /**
     * The phase's `cycle = 0, wave_no = 0` is a sentinel `Wave.create` rejects outright, so a boss
     * capture could be written and then never read back — which is what `capture:reload` does to a
     * capture that is already a boss run.
     */
    it('should rebuild the synthetic phase, whose numbering an announced wave may not have', () => {
      const rebuilt = toCapture(mockRow({ kind: CaptureKind.BOSS_RUN }), null, [
        {
          cycle: 0,
          waveNo: 0,
          isBoss: false,
          startedAt: START,
          endedAt: new Date('2026-01-01T00:07:51.000Z'),
        },
        {
          cycle: 1,
          waveNo: 1,
          isBoss: false,
          startedAt: new Date('2026-01-01T00:07:51.000Z'),
          endedAt: null,
        },
      ]);

      expect(rebuilt.waves.map((each) => [each.cycle, each.waveNo])).toEqual([
        [0, 0],
        [1, 1],
      ]);
      expect(rebuilt.waveAt(new Date('2026-01-01T00:04:00.000Z'))?.waveNo).toBe(0);
    });

    it('should rebuild a hunt capture with the hunt row it joined', () => {
      const rebuilt = toCapture(mockRow(), { gameKey: 'glooth-cave', name: 'Glooth Bandit' }, []);

      expect(rebuilt.kind).toBe(CaptureKind.HUNT);
      expect(rebuilt.huntGameKey).toBe('glooth-cave');
      expect(rebuilt.huntName).toBe('Glooth Bandit');
    });
  });
});
