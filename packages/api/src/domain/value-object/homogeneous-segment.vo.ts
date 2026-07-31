import { UnprocessableEntityException } from '@nestjs/common';

export type HomogeneousSegmentPropsType = {
  startedAt: Date;
  /** Null when the capture never closed — the file ends without a final frame. */
  endedAt: Date | null;
  /** When the party's state moved. Null exactly when the capture stayed homogeneous. */
  heterogeneousAt: Date | null;
};

/**
 * The window of a capture that is still one experiment — from `started_at` until the first thing
 * that changed the character, or the end of the capture when nothing did.
 *
 * **This exists so the denominator has one home.** Every A/B figure divides recorded damage by
 * time, and dividing by the capture's declared duration when its build moved six minutes in is the
 * entire failure mode of the item this serves. Captures 5 and 6 (Draken, 2026-07-31) each went
 * heterogeneous on `levelup` inside a ten-minute run, leaving 2.8 and 5.6 usable minutes; a rate
 * over ten minutes would have understated both by more than half.
 *
 * The boundary is exclusive: an event *at* `heterogeneousAt` is already on the far side of the
 * change and never counts.
 */
export class HomogeneousSegment {
  private constructor(
    public readonly startedAt: Date,
    public readonly endsAt: Date,
    private readonly captureEndedAt: Date | null,
  ) {}

  /**
   * A capture with neither an end nor a heterogeneity instant has no measurable window at all —
   * it never closed and nothing interrupted it, so nothing bounds it. That is a refusal rather
   * than a guess, because the alternative is inventing a denominator.
   */
  static create(props: HomogeneousSegmentPropsType): HomogeneousSegment {
    const boundaries = [props.endedAt, props.heterogeneousAt].filter(
      (each): each is Date => each !== null,
    );

    if (boundaries.length === 0) {
      throw new UnprocessableEntityException(
        'The capture has neither an end nor a heterogeneity instant, so its segment has no duration',
      );
    }

    const endsAt = boundaries.reduce((earliest, each) => (each < earliest ? each : earliest));

    if (endsAt <= props.startedAt) {
      throw new UnprocessableEntityException(
        'The capture went heterogeneous at or before it started, so its segment is empty',
      );
    }

    return new HomogeneousSegment(props.startedAt, endsAt, props.endedAt);
  }

  get durationMs(): number {
    return this.endsAt.getTime() - this.startedAt.getTime();
  }

  /**
   * How much of the capture's wall-clock the segment threw away, as a share of the whole. Null when
   * the capture never closed: the amount discarded is unknown, and reporting `0` would claim the
   * sample is whole when nothing establishes that.
   *
   * A caller cannot judge a rate without this. 2.8 usable minutes of a 10-minute run is a real
   * measurement and a weak one, and only this number says which.
   */
  get discardedShare(): number | null {
    if (this.captureEndedAt === null) return null;

    const wallClockMs = this.captureEndedAt.getTime() - this.startedAt.getTime();

    if (wallClockMs <= 0) return null;

    return (wallClockMs - this.durationMs) / wallClockMs;
  }

  /** Whether an event recorded at this instant falls inside the segment. */
  includes(at: Date): boolean {
    return at >= this.startedAt && at < this.endsAt;
  }
}
