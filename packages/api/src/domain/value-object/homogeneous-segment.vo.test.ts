import { UnprocessableEntityException } from '@nestjs/common';

import { HomogeneousSegment } from './homogeneous-segment.vo';

const STARTED_AT = new Date('2026-07-31T12:54:18.920Z');
/** Ten minutes, the declared length of captures 5 and 6. */
const ENDED_AT = new Date('2026-07-31T13:04:18.920Z');
/** 2.8 minutes in — where capture 5 actually went heterogeneous on `levelup`. */
const HETEROGENEOUS_AT = new Date('2026-07-31T12:57:02.769Z');

function makeSut(props?: { endedAt?: Date | null; heterogeneousAt?: Date | null }) {
  return HomogeneousSegment.create({
    startedAt: STARTED_AT,
    endedAt: props?.endedAt === undefined ? ENDED_AT : props.endedAt,
    heterogeneousAt: props?.heterogeneousAt ?? null,
  });
}

describe('HomogeneousSegment', () => {
  describe('create', () => {
    it('should end at the capture end when nothing interrupted it', () => {
      expect(makeSut().endsAt).toEqual(ENDED_AT);
    });

    it('should end at the heterogeneity instant rather than the capture end', () => {
      expect(makeSut({ heterogeneousAt: HETEROGENEOUS_AT }).endsAt).toEqual(HETEROGENEOUS_AT);
    });

    it('should end at the capture end when it precedes the heterogeneity instant', () => {
      const sut = makeSut({ heterogeneousAt: new Date('2026-07-31T13:10:00.000Z') });

      expect(sut.endsAt).toEqual(ENDED_AT);
    });

    it('should refuse a capture with neither an end nor a heterogeneity instant', () => {
      expect(() => makeSut({ endedAt: null })).toThrow(UnprocessableEntityException);
    });

    it('should refuse a capture that went heterogeneous before it started', () => {
      const sut = () =>
        makeSut({ heterogeneousAt: new Date('2026-07-31T12:54:18.919Z'), endedAt: null });

      expect(sut).toThrow(UnprocessableEntityException);
    });
  });

  describe('durationMs', () => {
    it("should measure the segment, not the capture's declared duration", () => {
      const sut = makeSut({ heterogeneousAt: HETEROGENEOUS_AT });

      expect(sut.durationMs).toBe(163_849);
      expect(sut.durationMs).not.toBe(600_000);
    });

    it('should measure the whole capture when it stayed homogeneous', () => {
      expect(makeSut().durationMs).toBe(600_000);
    });
  });

  describe('discardedShare', () => {
    it('should report the share of wall-clock the segment threw away', () => {
      const sut = makeSut({ heterogeneousAt: HETEROGENEOUS_AT });

      expect(sut.discardedShare).toBeCloseTo(0.727, 3);
    });

    it('should report nothing discarded when the segment covers the whole capture', () => {
      expect(makeSut().discardedShare).toBe(0);
    });

    it('should be null rather than zero when the capture never closed', () => {
      const sut = makeSut({ endedAt: null, heterogeneousAt: HETEROGENEOUS_AT });

      expect(sut.discardedShare).toBeNull();
    });
  });

  describe('includes', () => {
    it('should exclude an event at the very instant the state changed', () => {
      const sut = makeSut({ heterogeneousAt: HETEROGENEOUS_AT });

      expect(sut.includes(HETEROGENEOUS_AT)).toBe(false);
      expect(sut.includes(new Date(HETEROGENEOUS_AT.getTime() - 1))).toBe(true);
    });

    it('should include an event at the instant the capture started', () => {
      expect(makeSut().includes(STARTED_AT)).toBe(true);
    });
  });
});
