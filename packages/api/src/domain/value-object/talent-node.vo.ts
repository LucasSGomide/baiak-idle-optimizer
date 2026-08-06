import { BadRequestException } from '@nestjs/common';

import { TalentNodeKind } from './talent-node-kind.enum';

export type TalentNodePropsType = {
  /** The game's internal node id (`p_might`, `k_fury`) — the build code's payload order sorts on it. */
  gameKey: string;
  name: string;
  kind: TalentNodeKind;
  /** The per-rank price for a small, the flat price for a notable. */
  cost: number;
  maxRank: number;
  /**
   * Sibling node game keys. **ANY-of**, not all-of: holding ≥1 rank in one of them unlocks this
   * node. See {@link TalentNode} for why that is not what the wiki says.
   */
  requires: ReadonlyArray<string>;
};

/**
 * One node of a vocation's talent tree, and the cost model that prices it.
 *
 * Two rules the wiki gets wrong or leaves implicit, both verified against the simulator:
 *
 * - **Smalls accumulate.** Rank `r` itself costs `r × cost`, so reaching rank `r` costs
 *   `cost × r(r+1)/2`. Notables are single-purchase and cost `cost` flat at any held rank.
 * - **Prerequisites are ANY-of.** Verified against a real in-game Paladin build (2026-07-24) that
 *   holds Marksman without Positional Tactics, Volley without Sharpshooter, Zealot without Divine
 *   Grace and Relentless without Crusader. `docs/knowledge-base/wiki/05-arvore-de-talentos.md` claims all-of; it is
 *   wrong, and believing it makes deep nodes look far more expensive than they are.
 *
 * The node prices ranks; it does not judge them. Whether a held rank is legal is
 * `TalentAllocation`'s question, because the answer depends on the rest of the allocation.
 */
export class TalentNode {
  private constructor(private readonly props: TalentNodePropsType) {}

  static create(props: TalentNodePropsType): TalentNode {
    if (props.gameKey.length === 0) {
      throw new BadRequestException('Talent node game key is required');
    }

    if (!Number.isInteger(props.cost) || props.cost <= 0) {
      throw new BadRequestException(
        `Talent node "${props.gameKey}" must cost a positive whole number of points`,
      );
    }

    if (!Number.isInteger(props.maxRank) || props.maxRank <= 0) {
      throw new BadRequestException(`Talent node "${props.gameKey}" must allow at least one rank`);
    }

    return new TalentNode(
      Object.freeze({ ...props, requires: Object.freeze([...props.requires]) }),
    );
  }

  get gameKey(): string {
    return this.props.gameKey;
  }

  get name(): string {
    return this.props.name;
  }

  get kind(): TalentNodeKind {
    return this.props.kind;
  }

  get cost(): number {
    return this.props.cost;
  }

  get maxRank(): number {
    return this.props.maxRank;
  }

  get requires(): ReadonlyArray<string> {
    return this.props.requires;
  }

  /**
   * The cumulative points spent to hold `rank`. Rank 0 is free, a notable is flat, and a small is
   * the triangular sum `cost × rank × (rank + 1) / 2`.
   *
   * A rank above {@link maxRank} is priced rather than rejected — reporting the offending rank is
   * the allocation's job, and clamping here would hide it.
   */
  costAtRank(rank: number): number {
    if (rank <= 0) return 0;
    if (this.props.kind === TalentNodeKind.NOTABLE) return this.props.cost;

    return (this.props.cost * rank * (rank + 1)) / 2;
  }

  /** What maxing this node costs — the term the full-tree cost sums. */
  get fullCost(): number {
    return this.costAtRank(this.props.maxRank);
  }
}
