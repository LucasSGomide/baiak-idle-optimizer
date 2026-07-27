import {
  mockFxFrame,
  mockLevelupLogFrame,
  mockLogWaveFrame,
  MOCK_CAPTURE_START_MS,
  MOCK_FX_PAYLOADS,
} from './capture-frame.mock';
import { parseFrame } from './capture-frame.util';
import {
  readFxAttack,
  readFxCast,
  readFxHeal,
  readFxLevelup,
  readFxYield,
  readLevelupLog,
} from './fx-frame.util';

function makeSut() {
  const frame = (payload: Record<string, unknown>) => parseFrame(mockFxFrame(payload))!;

  return { sut: frame, mockPayloads: MOCK_FX_PAYLOADS };
}

describe('fx-frame.util', () => {
  describe('readFxCast', () => {
    it('should map an fx.cd frame to its words, cooldowns and group', () => {
      const { sut, mockPayloads } = makeSut();

      expect(readFxCast(sut(mockPayloads.cast))).toEqual({
        slot: 0,
        words: 'exori dir san',
        cdMs: 4000,
        gcdMs: 2000,
        group: 'attack',
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should return undefined for a different fx subtype', () => {
      const { sut, mockPayloads } = makeSut();

      expect(readFxCast(sut(mockPayloads.attack))).toBeUndefined();
    });
  });

  describe('readFxAttack', () => {
    it('should preserve the fractional measured interval', () => {
      const { sut, mockPayloads } = makeSut();

      expect(readFxAttack(sut(mockPayloads.attack))).toEqual({
        memberId: 0,
        intervalMs: 1606.425702811245,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });
  });

  describe('readFxYield', () => {
    it.each([
      ['xp', 2280],
      ['gold', 127],
    ])('should map an fx.%s frame to a yield of that kind', (kind, amount) => {
      const { sut, mockPayloads } = makeSut();
      const payload = kind === 'xp' ? mockPayloads.xp : mockPayloads.gold;

      expect(readFxYield(sut(payload))).toEqual(expect.objectContaining({ kind, amount }));
    });

    it('should return undefined for a subtype that is not a yield', () => {
      const { sut, mockPayloads } = makeSut();

      expect(readFxYield(sut(mockPayloads.cast))).toBeUndefined();
    });
  });

  describe('readFxLevelup', () => {
    it('should map an fx.levelup frame to its member', () => {
      const { sut, mockPayloads } = makeSut();

      expect(readFxLevelup(sut(mockPayloads.levelup))).toEqual({
        memberId: 1,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });
  });

  describe('readFxHeal', () => {
    it('should map an fx.heal frame to its target and amount', () => {
      const { sut, mockPayloads } = makeSut();

      expect(readFxHeal(sut(mockPayloads.heal))).toEqual({
        targetId: 0,
        amount: 498,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });
  });

  describe('readLevelupLog', () => {
    it('should read the character name and new level from the log frame', () => {
      expect(readLevelupLog(parseFrame(mockLevelupLogFrame())!)).toEqual({
        name: 'Finório',
        level: 180,
        at: new Date(MOCK_CAPTURE_START_MS),
      });
    });

    it('should ignore a wave announcement, which has params but no name', () => {
      expect(readLevelupLog(parseFrame(mockLogWaveFrame())!)).toBeUndefined();
    });
  });

  describe('unrecognised subtypes', () => {
    it('should be skipped by every reader rather than failing', () => {
      const { sut } = makeSut();
      const unknown = sut({ t: 'someFutureFx', whatever: 1 });

      expect([
        readFxCast(unknown),
        readFxAttack(unknown),
        readFxYield(unknown),
        readFxLevelup(unknown),
        readFxHeal(unknown),
      ]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    });
  });
});
