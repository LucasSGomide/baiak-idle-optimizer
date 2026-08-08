import { BossRunDisqualification } from './boss-run-disqualification.enum';
import {
  BOSS_SEGMENT_FLOOR_SECONDS,
  BOSS_TANKING_SHARE_FLOOR,
  BossRunQualification,
  type BossRunQualificationPropsType,
} from './boss-run-qualification.vo';

/** Capture 68's shape — 599 seconds against Rupture, 717 attack ticks. */
const STARTED_AT = new Date('2026-08-06T18:12:00.000Z');
const ENDED_AT = new Date('2026-08-06T18:21:59.000Z');

function makeSut(overrides?: Partial<BossRunQualificationPropsType>) {
  return BossRunQualification.create({
    captureId: 68,
    startedAt: STARTED_AT,
    endedAt: ENDED_AT,
    heterogeneousAt: null,
    tankHitsTaken: 92,
    partyHitsTaken: 100,
    ticks: 717,
    emptyTicks: 7,
    dealtEvents: 1_375,
    ...overrides,
  });
}

/** `startedAt` plus `seconds`, so a window can be built at an exact length. */
function endingAfter(seconds: number): Date {
  return new Date(STARTED_AT.getTime() + seconds * 1000);
}

describe('BossRunQualification', () => {
  describe('create', () => {
    it('should qualify a full pull the knight held', () => {
      const sut = makeSut();

      expect(sut.isQualified).toBe(true);
      expect(sut.reasons).toEqual([]);
    });

    it('should report every reason rather than the first one found', () => {
      const sut = makeSut({ endedAt: endingAfter(30), partyHitsTaken: 0, tankHitsTaken: 0 });

      expect(sut.reasons).toEqual([
        BossRunDisqualification.SHORT_SEGMENT,
        BossRunDisqualification.UNKNOWN_TANKING_SHARE,
      ]);
    });
  });

  describe('the segment floor', () => {
    it('should disqualify a pull shorter than the floor, carrying the measured seconds', () => {
      const sut = makeSut({ endedAt: endingAfter(BOSS_SEGMENT_FLOOR_SECONDS - 1) });

      expect(sut.reasons).toEqual([BossRunDisqualification.SHORT_SEGMENT]);
      expect(sut.segmentSeconds).toBe(BOSS_SEGMENT_FLOOR_SECONDS - 1);
    });

    it('should qualify a pull exactly at the floor', () => {
      const sut = makeSut({ endedAt: endingAfter(BOSS_SEGMENT_FLOOR_SECONDS) });

      expect(sut.isQualified).toBe(true);
    });

    it('should measure to the heterogeneity instant when it precedes the end', () => {
      const sut = makeSut({ heterogeneousAt: endingAfter(120) });

      expect(sut.segmentSeconds).toBe(120);
      expect(sut.isQualified).toBe(true);
    });

    it('should measure to the capture end when nothing interrupted it', () => {
      expect(makeSut().segmentSeconds).toBe(599);
    });

    it('should disqualify a capture nothing bounds, with no measured seconds to report', () => {
      const sut = makeSut({ endedAt: null, heterogeneousAt: null });

      expect(sut.reasons).toEqual([BossRunDisqualification.UNBOUNDED_SEGMENT]);
      expect(sut.segmentSeconds).toBeNull();
    });

    it('should report a backwards window as zero seconds, not as unbounded', () => {
      const sut = makeSut({ heterogeneousAt: endingAfter(-1) });

      expect(sut.reasons).toEqual([BossRunDisqualification.SHORT_SEGMENT]);
      expect(sut.segmentSeconds).toBe(0);
    });
  });

  describe('the tanking share floor', () => {
    it('should disqualify a pull where the knight lost aggro', () => {
      const sut = makeSut({ tankHitsTaken: 25 });

      expect(sut.reasons).toEqual([BossRunDisqualification.LOW_TANKING_SHARE]);
      expect(sut.tankingShare).toBe(0.25);
    });

    it('should disqualify the middle band a 70% threshold would wave through', () => {
      // Captures 32 and 46, measured: 80.4–80.5% of the hits, which no 70% threshold catches.
      const sut = makeSut({ tankHitsTaken: 402, partyHitsTaken: 500 });

      expect(sut.reasons).toEqual([BossRunDisqualification.LOW_TANKING_SHARE]);
    });

    it('should qualify a pull exactly at the floor', () => {
      const sut = makeSut({ tankHitsTaken: BOSS_TANKING_SHARE_FLOOR * 100 });

      expect(sut.isQualified).toBe(true);
    });

    it('should refuse to judge a pull where nobody was hit', () => {
      const sut = makeSut({ tankHitsTaken: 0, partyHitsTaken: 0 });

      expect(sut.reasons).toEqual([BossRunDisqualification.UNKNOWN_TANKING_SHARE]);
      expect(sut.tankingShare).toBeNull();
    });
  });

  describe('what it reports without judging', () => {
    it('should carry the empty tick share, which never disqualifies on its own', () => {
      const sut = makeSut({ ticks: 700, emptyTicks: 350 });

      expect(sut.emptyTickShare).toBe(0.5);
      expect(sut.isQualified).toBe(true);
    });

    it('should report a zero empty tick share for a capture with no ticks at all', () => {
      expect(makeSut({ ticks: 0, emptyTicks: 0 }).emptyTickShare).toBe(0);
    });

    it('should carry the share of wall-clock the segment discarded', () => {
      const sut = makeSut({ heterogeneousAt: endingAfter(300) });

      expect(sut.discardedShare).toBeCloseTo(0.499, 3);
    });

    it('should carry the tick and hit counts the report is read against', () => {
      const sut = makeSut();

      expect(sut.ticks).toBe(717);
      expect(sut.dealtEvents).toBe(1_375);
    });
  });
});
