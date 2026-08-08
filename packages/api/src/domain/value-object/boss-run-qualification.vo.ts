import { BossRunDisqualification } from './boss-run-disqualification.enum';
import { HomogeneousSegment } from './homogeneous-segment.vo';

const MS_PER_SECOND = 1000;

/**
 * The shortest boss pull that may be pooled, in seconds.
 *
 * Carried over from the hunt rule unchanged: bucketed across 7 full hunt runs the first 30 seconds
 * average 1747 party dps against ~2900 for everything after, and the four truncated Tactics stubs
 * sat 41% below the full runs. A boss pull that ends early is the same shape of sample — a warm-up
 * with no steady state behind it.
 */
export const BOSS_SEGMENT_FLOOR_SECONDS = 60;

/**
 * The knight's minimum share of the **hits** the party took.
 *
 * ~88% and not 70%: captures 37 and 45 lost aggro outright and both sat on the low-rank side of
 * their pair, flattering the buff in two separate experiments — but captures 32 and 46 sit at
 * 80.4–80.5%, a middle band a 70% threshold waves through.
 *
 * **Hits, because that is what the 88% was calibrated on.** A `taken` event carries a null `amount`
 * — its damage is in `hp` (roadmap 35) — and the published shares reproduce exactly from hit
 * counts: 91.3% on capture 30, 80.4 and 80.5 on 32 and 46, 25.6 on 37. By damage those same runs
 * read 92.9, 85.2, 83.5 and 35.2, so a threshold set at 88% means a different thing on each basis.
 *
 * **The two disagree most where it matters.** Capture 68 is 86.4% by hits and 97.7% by damage: the
 * knight takes the boss's big hits while the backline takes small chip damage, so a single-target
 * fight pulls them apart in a way a hunt does not. Which basis a boss run should be judged on is
 * open, and switching this to `hp` is a one-line change here plus a recalibrated threshold — not a
 * change to make silently, because it flips the verdict on half the boss captures on hand.
 *
 * **Whether this means the same thing against one boss is untested** (roadmap 49's fourth blocker).
 * It is the hunt number until a boss run contradicts it, and moving it is a visible diff here
 * rather than a judgement made per run.
 */
export const BOSS_TANKING_SHARE_FLOOR = 0.88;

export type BossRunQualificationPropsType = {
  captureId: number;
  startedAt: Date;
  /** Null when the capture never closed — the file ends without a final frame. */
  endedAt: Date | null;
  /** When the party's state moved. Null exactly when the capture stayed homogeneous. */
  heterogeneousAt: Date | null;
  /** Hits the knight took inside the segment. */
  tankHitsTaken: number;
  /** Hits the whole party took inside the segment, the knight included. */
  partyHitsTaken: number;
  /** `attack_tick` rows across the capture, party-wide. */
  ticks: number;
  /** Of those, the ones whose own interval held no damage. Reported, never a disqualifier. */
  emptyTicks: number;
  /** `dealt` events across the capture, party-wide. Reported so an empty pull is visible. */
  dealtEvents: number;
};

/**
 * Whether one boss run may be pooled into an arm, and if not, why not.
 *
 * **Every capture asked about comes back, disqualified ones included.** A run that silently
 * vanishes from a pooled average is the exact failure the hunt experiments hit: excluding capture
 * 37 moved Rapid Fire's apparent effect from +7.5% to +2.3%, and that was only visible because the
 * exclusion was written down. So this reports a verdict and a reason, and the operator excludes by
 * hand.
 *
 * Every reason is collected rather than the first one found — a run repaired for one problem and
 * re-recorded into the next is two wasted pulls.
 */
export class BossRunQualification {
  private constructor(
    public readonly captureId: number,
    /** Null exactly when the window is unbounded, which is also a disqualification. */
    public readonly segmentSeconds: number | null,
    /**
     * Share of the capture's wall-clock the segment threw away, or null when it never closed.
     * Not a disqualifier — a qualifying run that discarded half its file is still worth knowing
     * about before its numbers are read.
     */
    public readonly discardedShare: number | null,
    /** The knight's share of the hits the party took. Null when nobody was hit at all. */
    public readonly tankingShare: number | null,
    public readonly emptyTickShare: number,
    public readonly ticks: number,
    public readonly dealtEvents: number,
    public readonly reasons: ReadonlyArray<BossRunDisqualification>,
  ) {}

  static create(props: BossRunQualificationPropsType): BossRunQualification {
    const segment = segmentOf(props);
    const seconds = secondsOf(props, segment);
    const tankingShare =
      props.partyHitsTaken === 0 ? null : props.tankHitsTaken / props.partyHitsTaken;
    const reasons = [...segmentReasons(seconds), ...tankingReasons(tankingShare)];

    return new BossRunQualification(
      props.captureId,
      seconds,
      segment === undefined ? null : segment.discardedShare,
      tankingShare,
      props.ticks === 0 ? 0 : props.emptyTicks / props.ticks,
      props.ticks,
      props.dealtEvents,
      Object.freeze(reasons),
    );
  }

  get isQualified(): boolean {
    return this.reasons.length === 0;
  }
}

/**
 * Undefined rather than a thrown `UnprocessableEntityException`, which is what
 * {@link HomogeneousSegment.create} does with a window it cannot measure. A capture nothing bounds,
 * and one that went heterogeneous before it started, are both disqualified runs rather than failed
 * reports — and the whole point of this object is that every capture asked about comes back with a
 * verdict.
 *
 * The segment definition itself is not restated here: which of `ended_at` and `heterogeneous_at`
 * bounds the window is `HomogeneousSegment`'s single answer, and a second copy of that rule is how
 * two denominators start disagreeing.
 */
function segmentOf(props: BossRunQualificationPropsType): HomogeneousSegment | undefined {
  const endsAt = [props.endedAt, props.heterogeneousAt]
    .filter((each): each is Date => each !== null)
    .reduce<Date | undefined>(
      (earliest, each) => (earliest === undefined || each < earliest ? each : earliest),
      undefined,
    );

  if (endsAt === undefined || endsAt <= props.startedAt) return undefined;

  return HomogeneousSegment.create({
    startedAt: props.startedAt,
    endedAt: props.endedAt,
    heterogeneousAt: props.heterogeneousAt,
  });
}

/**
 * Null only for a window nothing bounds. A window that closed at or before it opened is zero
 * seconds — a real, measured, unusable length, and reporting it as unknown would hide that the
 * capture has boundaries and they are backwards.
 */
function secondsOf(
  props: BossRunQualificationPropsType,
  segment: HomogeneousSegment | undefined,
): number | null {
  if (segment !== undefined) return segment.durationMs / MS_PER_SECOND;

  return props.endedAt === null && props.heterogeneousAt === null ? null : 0;
}

function segmentReasons(seconds: number | null): BossRunDisqualification[] {
  if (seconds === null) return [BossRunDisqualification.UNBOUNDED_SEGMENT];

  return seconds < BOSS_SEGMENT_FLOOR_SECONDS ? [BossRunDisqualification.SHORT_SEGMENT] : [];
}

function tankingReasons(tankingShare: number | null): BossRunDisqualification[] {
  if (tankingShare === null) return [BossRunDisqualification.UNKNOWN_TANKING_SHARE];

  // At the floor exactly, the run stands: the threshold is the lowest share still readable, and a
  // strict comparison would make the boundary case depend on floating-point noise.
  return tankingShare < BOSS_TANKING_SHARE_FLOOR ? [BossRunDisqualification.LOW_TANKING_SHARE] : [];
}
