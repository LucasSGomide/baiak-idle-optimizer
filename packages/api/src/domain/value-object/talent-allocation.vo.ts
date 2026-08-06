import { BadRequestException } from '@nestjs/common';

import { StatSource } from './stat-source.enum';
import {
  expandEffectKey,
  StatVector,
  type StatEntryType,
  type TalentEffectType,
} from './stat-vector.vo';
import type { TalentNode } from './talent-node.vo';
import type { TalentTree } from './talent-tree.vo';
import { TalentViolationRule } from './talent-violation-rule.enum';

/** Node game key → held rank. Ranks of 0 are legal and mean the same as absence. */
export type TalentRanksType = Readonly<Record<string, number>>;

/** One node's rank moving between two allocations. Absence counts as rank 0, never as missing. */
export type NodeRankChangeType = {
  gameKey: string;
  before: number;
  after: number;
};

export type TalentViolationType = {
  rule: TalentViolationRule;
  /** The offending node, or undefined for a rule about the allocation as a whole (over budget). */
  nodeGameKey: string | undefined;
  /**
   * For {@link TalentViolationRule.MISSING_PREREQUISITE}, every node key that would satisfy it —
   * any one is enough. Empty for every other rule.
   */
  prerequisiteOptions: ReadonlyArray<string>;
  message: string;
};

export type TalentValidationType = {
  /** Empty when the allocation is legal. One entry per offending node, never a bare boolean. */
  violations: ReadonlyArray<TalentViolationType>;
  spent: number;
  budget: number;
  /** Points left to spend; 0 when the allocation is over budget. */
  unspent: number;
  isLegal: boolean;
};

/**
 * A proposed set of talent ranks, and the rules that decide whether the game would accept it.
 *
 * Validation returns **every** violation rather than failing on the first, because the caller is
 * expected to repair the allocation from the answer — a later roadmap item proposes allocations
 * from outside and needs to know each offending node and the rule it broke.
 *
 * The split between "malformed" and "illegal" is deliberate. A rank that is not a non-negative
 * whole number is not a build the game would reject, it is not a build at all, so `create` throws.
 * Everything a real allocation can get wrong — an unknown node, an over-max rank, a missing
 * prerequisite, an over-budget total — comes back as a violation.
 */
export class TalentAllocation {
  private constructor(private readonly ranksByGameKey: ReadonlyMap<string, number>) {}

  static create(ranks: TalentRanksType): TalentAllocation {
    const entries = Object.entries(ranks);
    const malformed = entries.filter(([, rank]) => !Number.isInteger(rank) || rank < 0);

    if (malformed.length > 0) {
      throw new BadRequestException(
        `Talent ranks must be non-negative whole numbers, got ${malformed
          .map(([gameKey, rank]) => `${gameKey}=${rank}`)
          .join(', ')}`,
      );
    }

    return new TalentAllocation(new Map(entries.filter(([, rank]) => rank > 0)));
  }

  static empty(): TalentAllocation {
    return new TalentAllocation(new Map());
  }

  /** Only the nodes actually held — a rank of 0 is dropped at construction. */
  get ranks(): TalentRanksType {
    return Object.fromEntries(this.ranksByGameKey);
  }

  rankOf(gameKey: string): number {
    return this.ranksByGameKey.get(gameKey) ?? 0;
  }

  /**
   * Every node whose rank differs between this allocation and `other`, as `other → this`.
   *
   * A node only one side holds appears with the other counted as 0 rather than being dropped: an
   * A/B run's independent variable is usually a node one side does not hold at all, and a diff that
   * silently skipped it would report the pair as identical.
   */
  differencesFrom(other: TalentAllocation): NodeRankChangeType[] {
    const gameKeys = new Set([...this.ranksByGameKey.keys(), ...other.ranksByGameKey.keys()]);

    return [...gameKeys]
      .map((gameKey) => ({ gameKey, before: other.rankOf(gameKey), after: this.rankOf(gameKey) }))
      .filter((change) => change.before !== change.after)
      .sort((left, right) => left.gameKey.localeCompare(right.gameKey));
  }

  /**
   * What the allocation costs in `tree`. Nodes the tree does not know, and ranks above a node's
   * max, contribute nothing — they are reported by {@link validateAgainst} instead, and pricing a
   * rank the game cannot sell would make the total meaningless.
   */
  costIn(tree: TalentTree): number {
    let spent = 0;

    for (const [gameKey, rank] of this.ranksByGameKey) {
      const node = tree.findNode(gameKey);

      if (node === undefined || rank > node.maxRank) continue;

      spent += node.costAtRank(rank);
    }

    return spent;
  }

  /**
   * What this allocation is worth, in the **same shape a character snapshot flattens to** — same
   * entry type, same `absorb_all` / `dmg_all` expansion, same per-rank rule — so a hypothetical
   * build sits next to a measured run with no translation.
   *
   * The result is **dense over `effects`**: every key those effects can produce appears, zero where
   * this allocation earns none of it. Hand in the whole tree's effects and an empty allocation
   * comes back as a zero vector rather than an empty list, which is what makes the marginal ladder
   * able to subtract one allocation's vector from another's without special-casing missing keys.
   */
  toStatVector(effects: ReadonlyArray<TalentEffectType>): StatEntryType[] {
    const vector = new StatVector();

    for (const effect of effects) {
      for (const statKey of expandEffectKey(effect.effectKey)) {
        vector.declare(statKey, StatSource.TALENT);
      }
    }

    for (const effect of effects) {
      const rank = this.rankOf(effect.nodeGameKey);

      if (rank === 0) continue;

      const contribution = effect.isPerRank ? effect.value * rank : effect.value;

      for (const statKey of expandEffectKey(effect.effectKey)) {
        vector.add(statKey, StatSource.TALENT, contribution);
      }
    }

    return vector.toRows();
  }

  validateAgainst(tree: TalentTree, budget: number): TalentValidationType {
    const violations = [...this.nodeViolations(tree), ...this.prerequisiteViolations(tree)];
    const spent = this.costIn(tree);

    if (spent > budget) {
      violations.push({
        rule: TalentViolationRule.OVER_BUDGET,
        nodeGameKey: undefined,
        prerequisiteOptions: [],
        message: `Over budget: ${spent} points spent, ${budget} available`,
      });
    }

    return {
      violations,
      spent,
      budget,
      unspent: Math.max(budget - spent, 0),
      isLegal: violations.length === 0,
    };
  }

  private nodeViolations(tree: TalentTree): TalentViolationType[] {
    const violations: TalentViolationType[] = [];

    for (const [gameKey, rank] of this.ranksByGameKey) {
      const node = tree.findNode(gameKey);

      if (node === undefined) {
        violations.push({
          rule: TalentViolationRule.UNKNOWN_NODE,
          nodeGameKey: gameKey,
          prerequisiteOptions: [],
          message: `"${gameKey}" is not a node of the ${tree.vocation} talent tree`,
        });
        continue;
      }

      if (rank > node.maxRank) {
        violations.push({
          rule: TalentViolationRule.RANK_EXCEEDS_MAX,
          nodeGameKey: gameKey,
          prerequisiteOptions: [],
          message: `${node.name} (${gameKey}): rank ${rank} exceeds its max of ${node.maxRank}`,
        });
      }
    }

    return violations;
  }

  /**
   * Prerequisites are **ANY-of**: one ranked entry in `requires` unlocks the node. Verified against
   * a real in-game Paladin build (2026-07-24); `docs/knowledge-base/wiki/05-arvore-de-talentos.md` claims all-of and is
   * wrong.
   */
  private prerequisiteViolations(tree: TalentTree): TalentViolationType[] {
    const violations: TalentViolationType[] = [];

    for (const gameKey of this.ranksByGameKey.keys()) {
      const node = tree.findNode(gameKey);

      if (node === undefined || node.requires.length === 0) continue;
      if (node.requires.some((required) => this.rankOf(required) > 0)) continue;

      violations.push({
        rule: TalentViolationRule.MISSING_PREREQUISITE,
        nodeGameKey: gameKey,
        prerequisiteOptions: node.requires,
        message: `${node.name} (${gameKey}) requires at least 1 rank in ${node.requires
          .map((required) => describeRequirement(tree.findNode(required), required))
          .join(' or ')}`,
      });
    }

    return violations;
  }
}

/** A prerequisite the tree does not contain still has to be named — the data is what is wrong. */
function describeRequirement(node: TalentNode | undefined, gameKey: string): string {
  return node === undefined ? gameKey : `${node.name} (${gameKey})`;
}
