import { BadRequestException } from '@nestjs/common';

import type { TalentNode } from './talent-node.vo';
import type { Vocation } from './vocation.enum';

/**
 * The build code's level field is decimal digits, or `F` meaning "all points unlocked". Sibling
 * task 02 parses it out of a code; the budget it implies is decided here, because only the tree
 * knows what "all points" costs.
 */
export const FULL_UNLOCK_LEVEL = 'F';

export type TalentLevelType = number | typeof FULL_UNLOCK_LEVEL;

export type TalentTreePropsType = {
  vocation: Vocation;
  nodes: ReadonlyArray<TalentNode>;
};

/**
 * One vocation's talent tree: its nodes, what maxing them all costs, and how a character level
 * turns into a point budget.
 *
 * The budget rule is one point per level — the paladin gained 8 levels in a single 123-minute
 * capture, which is why nothing downstream caches a ladder computed from it.
 */
export class TalentTree {
  private readonly nodesByGameKey: ReadonlyMap<string, TalentNode>;

  private constructor(private readonly props: TalentTreePropsType) {
    this.nodesByGameKey = new Map(props.nodes.map((node) => [node.gameKey, node]));
  }

  static create(props: TalentTreePropsType): TalentTree {
    if (props.nodes.length === 0) {
      throw new BadRequestException(`Talent tree for ${props.vocation} has no nodes`);
    }

    const gameKeys = props.nodes.map((node) => node.gameKey);
    const duplicates = gameKeys.filter((gameKey, index) => gameKeys.indexOf(gameKey) !== index);

    if (duplicates.length > 0) {
      throw new BadRequestException(
        `Talent tree for ${props.vocation} repeats the node(s) ${[...new Set(duplicates)].join(', ')}`,
      );
    }

    return new TalentTree({ ...props, nodes: Object.freeze([...props.nodes]) });
  }

  get vocation(): Vocation {
    return this.props.vocation;
  }

  get nodes(): ReadonlyArray<TalentNode> {
    return this.props.nodes;
  }

  findNode(gameKey: string): TalentNode | undefined {
    return this.nodesByGameKey.get(gameKey);
  }

  /** Every node at its max rank — matches the simulator: Knight 4,745 · Sorcerer 4,315 · Monk 4,425. */
  get fullCost(): number {
    return this.props.nodes.reduce((total, node) => total + node.fullCost, 0);
  }

  /** One point per level, or the whole tree when the level is `F`. */
  budgetForLevel(level: TalentLevelType): number {
    if (level === FULL_UNLOCK_LEVEL) return this.fullCost;

    if (!Number.isInteger(level) || level <= 0) {
      throw new BadRequestException(
        `Talent budget needs a positive whole level or "${FULL_UNLOCK_LEVEL}", got "${level}"`,
      );
    }

    return level;
  }
}
