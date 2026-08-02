import { BadRequestException } from '@nestjs/common';

import type { CalibrationObservable } from './calibration-observable.enum';
import type { PlannerObjective } from './planner-objective.enum';
import type { Vocation } from './vocation.enum';

export type StatCalibrationPropsType = {
  statKey: string;
  objective: PlannerObjective;
  /** Null when the weight holds for every vocation. See {@link StatCalibrationSet.find}. */
  vocation: Vocation | null;
  /** Percent of damage per stat point. `atkPct` measured 1.56, `attackSpeedPct` measured 0. */
  weight: number;
  /** The between-run 95% bounds. Null only where a single measurement carries no spread at all. */
  intervalLow: number | null;
  intervalHigh: number | null;
  observable: CalibrationObservable;
  /** The stat totals the weight was measured between — `atkPct` 22 → 8, not talent ranks. */
  measuredFrom: number;
  measuredTo: number;
  /** Every capture on both sides. Never one pair: a usable experiment is 3–5 runs a side. */
  captureIds: ReadonlyArray<number>;
  /**
   * False when the number is reproducible but the mechanism is not understood. `attackSpeedPct`
   * measures +12.8% attacks and 0% damage; seeding a bare 0 would record that contradiction as a
   * settled fact.
   */
  isExplained: boolean;
  measuredAt: Date;
};

/**
 * One stat's worth, measured from controlled A/B runs rather than asserted.
 *
 * This replaces a hand-written constant that scored one point of `atkPct` the same as one point of
 * `critChance` with nothing behind it. The measured answer is that they are **not** equal, and that
 * `atkPct` is not even the same *kind* of term as an element damage stat: fitting
 * `damage ∝ (1 + k · stat)` gives k ≈ 1.0 for `dmg_holy` — a plain multiplier — and k ≈ 1.79 for
 * `atkPct`.
 *
 * **A weight is local to the build it was measured near.** `atkPct` at 1.56 came from a run pair
 * going 22 → 8; nothing establishes that it holds at 60. {@link measuredFrom} and {@link measuredTo}
 * are stored so a caller can see how far it is extrapolating rather than discovering it later.
 *
 * Numbers and method: `measurements/2026-08-01-ab-stat-weights.md`.
 */
export class StatCalibration {
  private constructor(private readonly props: StatCalibrationPropsType) {}

  static create(props: StatCalibrationPropsType): StatCalibration {
    // One run is not an experiment. Every measured weight in the record pools 3–5 captures a side,
    // and a row that cannot name them cannot be audited against the captures it claims to come from.
    if (props.captureIds.length < 2) {
      throw new BadRequestException(
        `Calibration of "${props.statKey}" cites ${props.captureIds.length} capture(s); a measured ` +
          `weight pools runs from both sides and needs at least 2`,
      );
    }

    if (props.measuredFrom === props.measuredTo) {
      throw new BadRequestException(
        `Calibration of "${props.statKey}" was measured between two identical stat totals ` +
          `(${props.measuredFrom}); there is no contrast to divide by`,
      );
    }

    if (
      props.intervalLow !== null &&
      props.intervalHigh !== null &&
      props.intervalLow > props.intervalHigh
    ) {
      throw new BadRequestException(
        `Calibration of "${props.statKey}" has an inverted interval ` +
          `[${props.intervalLow}, ${props.intervalHigh}]`,
      );
    }

    return new StatCalibration({ ...props, captureIds: Object.freeze([...props.captureIds]) });
  }

  get statKey(): string {
    return this.props.statKey;
  }

  get objective(): PlannerObjective {
    return this.props.objective;
  }

  get vocation(): Vocation | null {
    return this.props.vocation;
  }

  get weight(): number {
    return this.props.weight;
  }

  get intervalLow(): number | null {
    return this.props.intervalLow;
  }

  get intervalHigh(): number | null {
    return this.props.intervalHigh;
  }

  get observable(): CalibrationObservable {
    return this.props.observable;
  }

  get measuredFrom(): number {
    return this.props.measuredFrom;
  }

  get measuredTo(): number {
    return this.props.measuredTo;
  }

  get captureIds(): ReadonlyArray<number> {
    return this.props.captureIds;
  }

  get isExplained(): boolean {
    return this.props.isExplained;
  }

  get measuredAt(): Date {
    return this.props.measuredAt;
  }

  /**
   * Whether the measurement failed to establish a direction. `special_tactics` on the paladin came
   * back at −0.9% with an interval spanning zero: a real bound, not a point estimate, and presenting
   * it as "worth 0.9% less" would invent a finding the runs do not support.
   *
   * An absent interval is **not** treated as spanning zero — it means no spread was recorded, which
   * is a different claim.
   */
  get spansZero(): boolean {
    if (this.props.intervalLow === null || this.props.intervalHigh === null) return false;

    return this.props.intervalLow <= 0 && this.props.intervalHigh >= 0;
  }

  /** How far `statTotal` sits outside the contrast this weight was measured across, as a share. */
  extrapolationFrom(statTotal: number): number {
    const [low, high] =
      this.props.measuredFrom < this.props.measuredTo
        ? [this.props.measuredFrom, this.props.measuredTo]
        : [this.props.measuredTo, this.props.measuredFrom];

    if (statTotal >= low && statTotal <= high) return 0;

    const span = high - low;
    const distance = statTotal < low ? low - statTotal : statTotal - high;

    return distance / span;
  }
}

/**
 * Every calibrated weight on hand, and the rule for picking one.
 *
 * The rule exists because **a weight can depend on who holds the stat**. Battle Tactics measured
 * +3.9% party damage on the knight and a tightly bounded null on the paladin — the same node, the
 * same objective, opposite answers. A flat `statKey → number` table cannot express that, so lookups
 * resolve vocation-specific before vocation-agnostic.
 */
export class StatCalibrationSet {
  private constructor(private readonly calibrations: ReadonlyArray<StatCalibration>) {}

  static create(calibrations: ReadonlyArray<StatCalibration>): StatCalibrationSet {
    return new StatCalibrationSet(Object.freeze([...calibrations]));
  }

  static empty(): StatCalibrationSet {
    return new StatCalibrationSet([]);
  }

  get all(): ReadonlyArray<StatCalibration> {
    return this.calibrations;
  }

  get isEmpty(): boolean {
    return this.calibrations.length === 0;
  }

  /**
   * The calibration to use for `statKey`, preferring one measured on `vocation` over one measured
   * without a vocation. Undefined when neither exists — the caller falls back to the hand-written
   * weights, which is what makes a partial calibration usable.
   */
  find(
    statKey: string,
    objective: PlannerObjective,
    vocation?: Vocation,
  ): StatCalibration | undefined {
    const candidates = this.calibrations.filter(
      (each) => each.statKey === statKey && each.objective === objective,
    );

    if (vocation !== undefined) {
      const specific = candidates.find((each) => each.vocation === vocation);

      if (specific !== undefined) return specific;
    }

    return candidates.find((each) => each.vocation === null);
  }
}
