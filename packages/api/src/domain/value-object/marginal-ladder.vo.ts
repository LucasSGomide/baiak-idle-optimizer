import { BadRequestException } from '@nestjs/common';

import { DAMAGE_MODEL, scoreStatDelta } from './objective-weighting.vo';
import type { PlannerObjective } from './planner-objective.enum';
import type { StatCalibrationSet } from './stat-calibration.vo';
import { StatSource } from './stat-source.enum';
import { expandEffectKey, type StatEntryType, type TalentEffectType } from './stat-vector.vo';
import type { TalentAllocation } from './talent-allocation.vo';
import type { TalentTree } from './talent-tree.vo';
import type { TargetContext } from './target-context.vo';
import type { Vocation } from './vocation.enum';

export type LadderEntryType = {
  nodeGameKey: string;
  nodeName: string;
  /** The rank this one point would buy — always the held rank plus one. */
  nextRank: number;
  /** `costAtRank(r+1) − costAtRank(r)`, never the node's flat `cost`. */
  pointCost: number;
  /** What the point adds to the stat vector. */
  statDelta: StatEntryType[];
  /**
   * The objective's weighted stat delta divided by {@link pointCost}. **A relative ranking, not a
   * damage figure** — see `objective-weighting.vo.ts`. Undefined when nothing scores it, which is
   * only legal while `unverifiedFields` names why.
   */
  scorePerPoint: number | undefined;
};

export type MarginalLadderPropsType = {
  objective: PlannerObjective;
  /** Points still available — what capped which next ranks made the ladder. */
  budgetRemaining: number;
  entries: ReadonlyArray<LadderEntryType>;
  unverifiedFields: ReadonlyArray<string>;
  /**
   * Stat keys this ladder priced from a measured weight rather than the hand-written constant. The
   * counterpart to {@link unverifiedFields}: one says what is guessed, this says what is not.
   */
  calibratedFields: ReadonlyArray<string>;
};

/**
 * The next point, ranked. For a held allocation and a target, every **legal** next rank scored by
 * what it buys per point spent.
 *
 * Three things keep it honest, and all three are load-bearing:
 *
 * 1. **Only legal points appear.** A node whose ANY-of prerequisite is unmet, one already at max,
 *    and one whose next rank costs more than the remaining budget are all absent — not present with
 *    a low score. A ladder you cannot act on is worse than a shorter one.
 * 2. **Ranks are priced incrementally.** A small's rank `r+1` costs `cost × (r+1)`, so a node held
 *    at rank 9 is an order of magnitude worse per point than the same node at rank 1. Ranking on
 *    the flat `cost` would inverse exactly that.
 * 3. **The score is never presented as damage.** Resistance weighting is measured; the base roll is
 *    not modelled at all, so every contributing unverified term is named and construction refuses a
 *    ladder that scores nothing without saying why.
 */
export class MarginalLadder {
  private constructor(private readonly props: MarginalLadderPropsType) {}

  static create(props: MarginalLadderPropsType): MarginalLadder {
    const unscored = props.entries.filter((entry) => entry.scorePerPoint === undefined);

    if (unscored.length > 0 && props.unverifiedFields.length === 0) {
      throw new BadRequestException(
        `Marginal ladder leaves ${unscored.length} entr${unscored.length === 1 ? 'y' : 'ies'} ` +
          `unscored without naming anything as unverified`,
      );
    }

    // Best first. An unscored entry sorts last rather than being dropped — it is still a legal
    // point, and hiding it would misreport what is available.
    const entries = [...props.entries].sort(
      (left, right) => (right.scorePerPoint ?? -Infinity) - (left.scorePerPoint ?? -Infinity),
    );

    return new MarginalLadder({
      ...props,
      entries: Object.freeze(entries),
      unverifiedFields: Object.freeze([...props.unverifiedFields]),
      calibratedFields: Object.freeze([...props.calibratedFields]),
    });
  }

  /**
   * Builds the ladder for `allocation` against `tree`, scoring each legal next point with
   * `objective` against `context`.
   */
  static forAllocation(input: {
    tree: TalentTree;
    allocation: TalentAllocation;
    effects: ReadonlyArray<TalentEffectType>;
    objective: PlannerObjective;
    context: TargetContext;
    budgetRemaining: number;
    /** Whose tree this is. Only changes the ranking for a stat measured to differ by holder. */
    vocation?: Vocation;
    /** Measured weights, where any exist. Omitted means the hand-written constants govern. */
    calibrations?: StatCalibrationSet;
  }): MarginalLadder {
    const entries: LadderEntryType[] = [];
    const unverified = new Set<string>([DAMAGE_MODEL]);
    const calibrated = new Set<string>();
    const weighting = { calibrations: input.calibrations, vocation: input.vocation };

    for (const node of input.tree.nodes) {
      const heldRank = input.allocation.rankOf(node.gameKey);
      const nextRank = heldRank + 1;

      if (nextRank > node.maxRank) continue;
      if (!MarginalLadder.prerequisitesMet(node.requires, input.allocation)) continue;

      const pointCost = node.costAtRank(nextRank) - node.costAtRank(heldRank);

      if (pointCost > input.budgetRemaining) continue;

      const statDelta = MarginalLadder.deltaFor(node.gameKey, heldRank, nextRank, input.effects);
      const {
        score,
        unverified: leaned,
        calibrated: priced,
      } = scoreStatDelta(statDelta, input.objective, input.context, weighting);

      for (const term of leaned) unverified.add(term);
      for (const term of priced) calibrated.add(term);

      entries.push({
        nodeGameKey: node.gameKey,
        nodeName: node.name,
        nextRank,
        pointCost,
        statDelta,
        scorePerPoint: score === 0 ? undefined : score / pointCost,
      });
    }

    return MarginalLadder.create({
      objective: input.objective,
      budgetRemaining: input.budgetRemaining,
      entries,
      unverifiedFields: [...unverified].sort(),
      calibratedFields: [...calibrated].sort(),
    });
  }

  /** ANY-of: one ranked prerequisite is enough. A node with no `requires` is always open. */
  private static prerequisitesMet(
    requires: ReadonlyArray<string>,
    allocation: TalentAllocation,
  ): boolean {
    return requires.length === 0 || requires.some((required) => allocation.rankOf(required) > 0);
  }

  /**
   * What one more rank adds. A small contributes its `value` once more; a notable contributes its
   * whole flat value at rank 1 and nothing after — the same split as the cost model, applied to
   * effects rather than points.
   */
  private static deltaFor(
    gameKey: string,
    heldRank: number,
    nextRank: number,
    effects: ReadonlyArray<TalentEffectType>,
  ): StatEntryType[] {
    const delta: StatEntryType[] = [];

    for (const effect of effects) {
      if (effect.nodeGameKey !== gameKey) continue;

      const contribution = effect.isPerRank
        ? effect.value * nextRank - effect.value * heldRank
        : heldRank === 0
          ? effect.value
          : 0;

      if (contribution === 0) continue;

      for (const statKey of expandEffectKey(effect.effectKey)) {
        delta.push({ statKey, value: contribution, source: StatSource.TALENT });
      }
    }

    return delta;
  }

  get objective(): PlannerObjective {
    return this.props.objective;
  }

  get budgetRemaining(): number {
    return this.props.budgetRemaining;
  }

  /** Best per point first; an unscored but legal point sorts last. */
  get entries(): ReadonlyArray<LadderEntryType> {
    return this.props.entries;
  }

  get unverifiedFields(): ReadonlyArray<string> {
    return this.props.unverifiedFields;
  }

  get calibratedFields(): ReadonlyArray<string> {
    return this.props.calibratedFields;
  }

  get isUncertain(): boolean {
    return this.props.unverifiedFields.length > 0;
  }
}
