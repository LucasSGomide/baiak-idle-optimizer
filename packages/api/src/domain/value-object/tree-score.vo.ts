import { BadRequestException } from '@nestjs/common';

import type { FilterPreset } from './filter-preset.vo';
import { NodeAffordability } from './node-affordability.enum';
import { DAMAGE_MODEL, UNVERIFIED_STAT_KEYS } from './objective-weighting.vo';
import type { ScoreTier } from './score-tier.enum';
import { intensityFor, tierFor } from './score-tier.enum';
import { scoreSpecialEffect } from './special-effect-scoring.vo';
import type { SpecialUnratedReason } from './special-unrated-reason.enum';
import { StatSource } from './stat-source.enum';
import { expandEffectKey, type StatEntryType, type TalentEffectType } from './stat-vector.vo';
import type { TalentAllocation } from './talent-allocation.vo';
import type { TalentNode } from './talent-node.vo';
import type { TalentTree } from './talent-tree.vo';
import type { TargetContext } from './target-context.vo';
import type { WeightingOptionsType } from './objective-weighting.vo';

export type NodeScoreType = {
  nodeGameKey: string;
  nodeName: string;
  heldRank: number;
  /** The rank one more point would buy, or undefined at max rank. */
  nextRank: number | undefined;
  /** `costAtRank(r+1) − costAtRank(r)`, never the node's flat `cost`. Zero at max rank. */
  pointCost: number;
  /** Points to buy one rank of every prerequisite still unmet, down the cheapest branch. */
  unlockCost: number;
  /** {@link pointCost} + {@link unlockCost} — what reaching this node actually costs from here. */
  pathCost: number;
  /** The additive stat delta one more rank buys. */
  statDelta: StatEntryType[];
  /**
   * Weighted value ÷ {@link pathCost}, on the **additive (green) scale**. A relative ranking, never
   * a damage figure. Undefined when the filter values this node at nothing — *unrated*, which is
   * not the same claim as a low score.
   */
  statScore: number | undefined;
  /** The colour band for {@link statScore}. Undefined exactly when the score is. */
  statTier: ScoreTier | undefined;
  /**
   * How brightly to paint {@link statScore}, `0`–`1`, on a curve the eye reads better than five
   * bands do. Undefined exactly when the score is. See `intensityFor`.
   */
  statIntensity: number | undefined;
  /**
   * Weighted value ÷ {@link pathCost}, on the **special (blue) scale** — a percentage gain in what
   * the filter's objective measures. **Never comparable to {@link statScore} and never summed with
   * it**: nothing measured converts a special effect into a stat point.
   */
  specialScore: number | undefined;
  /** The colour band for {@link specialScore}. Undefined exactly when that score is. */
  specialTier: ScoreTier | undefined;
  /** {@link statIntensity}'s counterpart, banded against the best score on the special scale. */
  specialIntensity: number | undefined;
  /** Why a `special_*` node carries no score. Undefined when it carries one, or has no special. */
  specialUnratedReason: SpecialUnratedReason | undefined;
  affordability: NodeAffordability;
};

export type TreeScorePropsType = {
  filterKey: string;
  budgetRemaining: number;
  nodes: ReadonlyArray<NodeScoreType>;
  unverifiedFields: ReadonlyArray<string>;
  calibratedFields: ReadonlyArray<string>;
};

/**
 * Every node of a tree, scored — the gradient the planner paints.
 *
 * **This is deliberately the opposite read to `MarginalLadder`.** The ladder shows only *legal next
 * points* (`marginal-ladder.vo.ts:40`), because a list you cannot act on is worse than a short one.
 * A colour gradient has the opposite need: a locked node with no colour is a hole in the tree, and
 * the whole question the screen answers is "what should I be working *towards*".
 *
 * Two rules make that possible, and both are load-bearing:
 *
 * 1. **Score is path cost, not per-point value.** Value gained ÷ (incremental rank cost + the
 *    cheapest unmet prerequisite chain). Per-node greedy is not enough: Divine Caldera sits behind
 *    `p_leech` (lifeLeech) and `p_pace` (expPct), both weighted zero under a DPS filter, so greedy
 *    never unlocks the node the hand-built ladder calls core. Path cost reaches it for one extra
 *    point.
 *
 *    Roadmap 32 turned that from a nicety into a requirement: `attackSpeedPct` measured **0**, so a
 *    greedy walk over the real Paladin tree stalls dead at Rapid Fire — a gateway node the tier above
 *    depends on (`stat-calibration-sanity.integration.test.ts` asserts the stall on purpose). A node
 *    worth nothing on its own but required to reach something valuable must still be reachable.
 *
 * 2. **Unrated is not zero.** A node no weight in the filter touches comes back with no score and no
 *    tier. Dark green means "bad pick"; painting an unmeasured node dark green asserts a judgement
 *    nobody has made.
 *
 * 3. **Two scales, never merged.** Additive stat effects score on the green scale
 *    ({@link NodeScoreType.statScore}); `special_*` effects on a separate blue one
 *    ({@link NodeScoreType.specialScore}), banded against its own best. There is no measured
 *    conversion between them — roadmap 32 is the item that existed to find one and it did not — so
 *    nothing here sums or averages the two, and no getter returns a combined figure.
 */
export class TreeScore {
  private constructor(private readonly props: TreeScorePropsType) {}

  static create(props: TreeScorePropsType): TreeScore {
    const unrated = props.nodes.filter((node) => node.statScore === undefined);

    // The same refusal `MarginalLadder.create` makes: a score that leaves nodes unpriced while
    // naming nothing as unverified has quietly become an assertion.
    if (unrated.length > 0 && props.unverifiedFields.length === 0) {
      throw new BadRequestException(
        `Tree score leaves ${unrated.length} node(s) unrated without naming anything as unverified`,
      );
    }

    return new TreeScore({
      ...props,
      nodes: Object.freeze([...props.nodes]),
      unverifiedFields: Object.freeze([...props.unverifiedFields]),
      calibratedFields: Object.freeze([...props.calibratedFields]),
    });
  }

  /**
   * Scores every node of `tree` for the allocation held, under `preset`, against `context`.
   *
   * Nothing is filtered out — a locked node, a maxed node and one the budget cannot reach all appear,
   * carrying the state that says so.
   */
  static forAllocation(input: {
    tree: TalentTree;
    allocation: TalentAllocation;
    effects: ReadonlyArray<TalentEffectType>;
    preset: FilterPreset;
    context: TargetContext;
    budgetRemaining: number;
    weighting?: WeightingOptionsType;
  }): TreeScore {
    const unlockCosts = new UnlockCostResolver(input.tree, input.allocation);
    const unverified = new Set<string>([DAMAGE_MODEL]);
    const calibrated = new Set<string>();
    const scored: NodeScoreType[] = [];

    for (const node of input.tree.nodes) {
      const heldRank = input.allocation.rankOf(node.gameKey);
      const isMaxed = heldRank >= node.maxRank;
      const nextRank = isMaxed ? undefined : heldRank + 1;

      const pointCost = isMaxed ? 0 : node.costAtRank(heldRank + 1) - node.costAtRank(heldRank);
      const unlockCost = unlockCosts.forNode(node);
      const pathCost = pointCost + unlockCost;

      const statDelta = isMaxed
        ? []
        : TreeScore.deltaFor(node.gameKey, heldRank, heldRank + 1, input.effects);

      let value = 0;
      let specialValue = 0;
      let specialUnratedReason: SpecialUnratedReason | undefined;
      let hasSpecial = false;

      for (const entry of statDelta) {
        // `special_*` keys are the blue scale's business and are never summed in here — there is no
        // measured conversion between the two, and averaging them would invent one.
        if (isSpecial(entry.statKey)) {
          hasSpecial = true;

          const special = scoreSpecialEffect({
            statKey: entry.statKey,
            value: entry.value,
            preset: input.preset,
            context: input.context,
          });

          if (special.kind === 'scored') {
            specialValue += special.value;
            for (const term of special.unverified) unverified.add(term);
          } else {
            specialUnratedReason ??= special.reason;
          }

          continue;
        }

        const weight = input.preset.weightUnder(entry.statKey, input.context, input.weighting);

        if (
          input.weighting?.calibrations?.find(
            entry.statKey,
            input.preset.objective,
            input.weighting.vocation,
          ) !== undefined
        ) {
          calibrated.add(entry.statKey);
        }

        if (weight === 0 || entry.value === 0) continue;

        value += entry.value * weight;

        if (UNVERIFIED_STAT_KEYS.includes(entry.statKey)) unverified.add(entry.statKey);
      }

      scored.push({
        nodeGameKey: node.gameKey,
        nodeName: node.name,
        heldRank,
        nextRank,
        pointCost,
        unlockCost,
        pathCost,
        statDelta,
        // Path cost is never zero for a buyable node — the cheapest rank in any tree costs 1 — so
        // a zero is a maxed node with no next point, and an infinity is one a malformed seed left
        // unreachable. Both are unrated rather than scored at nothing.
        statScore:
          value === 0 || !Number.isFinite(pathCost) || pathCost === 0
            ? undefined
            : value / pathCost,
        statTier: undefined,
        statIntensity: undefined,
        specialScore:
          specialValue === 0 || !Number.isFinite(pathCost) || pathCost === 0
            ? undefined
            : specialValue / pathCost,
        specialTier: undefined,
        specialIntensity: undefined,
        // A node with no special at all is not "unrated" — there is nothing to rate. Only a node
        // that carries one and came back without a number owes a reason.
        specialUnratedReason: hasSpecial && specialValue === 0 ? specialUnratedReason : undefined,
        affordability: affordabilityOf({
          isMaxed,
          isLocked: unlockCost > 0,
          pathCost,
          budgetRemaining: input.budgetRemaining,
        }),
      });
    }

    return TreeScore.create({
      filterKey: input.preset.key,
      budgetRemaining: input.budgetRemaining,
      nodes: withTiers(scored),
      unverifiedFields: [...unverified].sort(),
      calibratedFields: [...calibrated].sort(),
    });
  }

  /**
   * What one more rank adds. A small contributes its `value` once more; a notable contributes its
   * whole flat value at rank 1 and nothing after — the same split the cost model makes, applied to
   * effects rather than to points.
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

  get filterKey(): string {
    return this.props.filterKey;
  }

  get budgetRemaining(): number {
    return this.props.budgetRemaining;
  }

  /** Every node of the tree, in the tree's own order. Nothing is dropped and nothing is sorted. */
  get nodes(): ReadonlyArray<NodeScoreType> {
    return this.props.nodes;
  }

  get unverifiedFields(): ReadonlyArray<string> {
    return this.props.unverifiedFields;
  }

  get calibratedFields(): ReadonlyArray<string> {
    return this.props.calibratedFields;
  }

  findNode(gameKey: string): NodeScoreType | undefined {
    return this.props.nodes.find((node) => node.nodeGameKey === gameKey);
  }
}

function isSpecial(statKey: string): boolean {
  return statKey.startsWith('special_');
}

function affordabilityOf(input: {
  isMaxed: boolean;
  isLocked: boolean;
  pathCost: number;
  budgetRemaining: number;
}): NodeAffordability {
  if (input.isMaxed) return NodeAffordability.MAXED;
  if (input.pathCost > input.budgetRemaining) return NodeAffordability.UNAFFORDABLE;
  if (input.isLocked) return NodeAffordability.LOCKED;

  return NodeAffordability.AFFORDABLE;
}

/**
 * Bands every scored node against the best score **on its own scale**.
 *
 * Two independent bandings, deliberately: the green and blue numbers have no measured conversion
 * between them, so a shared denominator would silently assert one. The colours are comparable
 * within a scale and meaningless across — which is the thing the screen has to say out loud.
 */
function withTiers(nodes: ReadonlyArray<NodeScoreType>): NodeScoreType[] {
  const bestStat = nodes.reduce((highest, node) => Math.max(highest, node.statScore ?? 0), 0);
  const bestSpecial = nodes.reduce((highest, node) => Math.max(highest, node.specialScore ?? 0), 0);

  return nodes.map((node) => ({
    ...node,
    statTier: node.statScore === undefined ? undefined : tierFor(node.statScore, bestStat),
    statIntensity:
      node.statScore === undefined ? undefined : intensityFor(node.statScore, bestStat),
    specialTier:
      node.specialScore === undefined ? undefined : tierFor(node.specialScore, bestSpecial),
    specialIntensity:
      node.specialScore === undefined ? undefined : intensityFor(node.specialScore, bestSpecial),
  }));
}

/**
 * What it costs to open a node whose prerequisites are unmet.
 *
 * Three things this gets right that a naive walk does not:
 *
 * - **Prerequisites are ANY-of** (`talent-node.vo.ts`), verified against a real in-game build. One
 *   ranked entry unlocks the node, so the chain takes the *cheapest* branch — believing the wiki's
 *   all-of claim makes deep nodes look far more expensive than they are.
 * - **One rank, not a full node.** Unlocking needs rank 1 of a prerequisite, which for a small is
 *   its base `cost` rather than its `fullCost`.
 * - **The chain is transitive.** A prerequisite that is itself locked contributes its own unlock
 *   cost, so a node three tiers deep is priced through the whole path rather than one level of it.
 *
 * Memoised per resolver, and cycle-guarded: the seeded trees are acyclic, but a bad seed must
 * degrade to "unreachable" rather than hang the request.
 */
class UnlockCostResolver {
  private readonly memo = new Map<string, number>();
  private readonly visiting = new Set<string>();

  constructor(
    private readonly tree: TalentTree,
    private readonly allocation: TalentAllocation,
  ) {}

  /** Zero when the node is already open. */
  forNode(node: TalentNode): number {
    if (node.requires.length === 0) return 0;
    if (node.requires.some((required) => this.allocation.rankOf(required) > 0)) return 0;

    const cached = this.memo.get(node.gameKey);

    if (cached !== undefined) return cached;

    // A cycle means the seed is malformed; price it as unreachable rather than recursing forever.
    if (this.visiting.has(node.gameKey)) return Number.POSITIVE_INFINITY;

    this.visiting.add(node.gameKey);

    const branches = node.requires.map((gameKey) => {
      const required = this.tree.findNode(gameKey);

      // A prerequisite naming a node the tree does not have is unsatisfiable, not free.
      if (required === undefined) return Number.POSITIVE_INFINITY;

      return required.costAtRank(1) + this.forNode(required);
    });

    this.visiting.delete(node.gameKey);

    const cheapest = Math.min(...branches);
    this.memo.set(node.gameKey, cheapest);

    return cheapest;
  }
}
