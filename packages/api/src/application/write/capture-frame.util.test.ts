import {
  mockFxFrame,
  mockJoinedFrame,
  mockLogTextFrame,
  mockLogWaveFrame,
  MOCK_CAPTURE_START_MS,
} from './capture-frame.mock';
import { parseFrame, readFxSubtype, readJoined, readWaveLogParams } from './capture-frame.util';

function makeSut() {
  const mockWaveLine = mockLogWaveFrame({ w: 10, total: 10, boss: true });
  const mockUnknownTypeLine = JSON.stringify({
    kind: 'msg',
    socket: 2,
    type: 'someFutureMessage',
    payload: { anything: true },
    seq: 41,
    t: MOCK_CAPTURE_START_MS,
  });
  // A capture is a recording of a live socket — the process is killed mid-write.
  const mockTruncatedLine = '{"kind":"msg","socket":1,"type":"fx","payl';

  return { sut: parseFrame, mockWaveLine, mockUnknownTypeLine, mockTruncatedLine };
}

describe('capture-frame.util', () => {
  describe('parseFrame', () => {
    it('should read the envelope of a well-formed frame', () => {
      const { sut, mockWaveLine } = makeSut();

      expect(sut(mockWaveLine)).toEqual(
        expect.objectContaining({ kind: 'msg', type: 'log', t: MOCK_CAPTURE_START_MS }),
      );
    });

    it('should return a frame for an unknown type rather than rejecting it', () => {
      const { sut, mockUnknownTypeLine } = makeSut();

      expect(sut(mockUnknownTypeLine)).toEqual(
        expect.objectContaining({ type: 'someFutureMessage' }),
      );
    });

    it('should skip a truncated trailing line instead of throwing', () => {
      const { sut, mockTruncatedLine } = makeSut();

      expect(sut(mockTruncatedLine)).toBeUndefined();
    });

    it('should skip a blank line', () => {
      const { sut } = makeSut();

      expect(sut('   ')).toBeUndefined();
    });

    it.each([
      ['a JSON array', '[1,2,3]'],
      ['a frame with no kind', '{"type":"fx","t":1}'],
      ['a frame with no usable timestamp', '{"kind":"msg","t":"not-a-number"}'],
    ])('should skip %s', (_label, line) => {
      const { sut } = makeSut();

      expect(sut(line)).toBeUndefined();
    });
  });

  describe('readWaveLogParams', () => {
    it('should read the wave announcement parameters', () => {
      const { sut, mockWaveLine } = makeSut();

      expect(readWaveLogParams(sut(mockWaveLine)!)).toEqual({
        hunt: 'Glooth Bandit',
        w: 10,
        total: 10,
        boss: ' (BOSS)',
      });
    });

    it('should ignore a log frame that carries no params', () => {
      const { sut } = makeSut();

      expect(readWaveLogParams(sut(mockLogTextFrame())!)).toBeUndefined();
    });
  });

  describe('readJoined', () => {
    it('should read the hunt game key', () => {
      const { sut } = makeSut();

      expect(readJoined(sut(mockJoinedFrame())!)).toEqual({ huntId: 'glooth-cave' });
    });
  });

  describe('readFxSubtype', () => {
    it('should read the subtype discriminator from the fx payload', () => {
      const { sut } = makeSut();

      expect(readFxSubtype(sut(mockFxFrame({ t: 'atk', memberId: 0, cd: 1606.42 }))!)).toBe('atk');
    });

    it('should return undefined for a frame that is not fx', () => {
      const { sut, mockWaveLine } = makeSut();

      expect(readFxSubtype(sut(mockWaveLine)!)).toBeUndefined();
    });
  });
});
