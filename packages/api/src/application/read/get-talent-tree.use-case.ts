import { Inject, Injectable } from '@nestjs/common';

import type { Vocation } from '../../domain/value-object/vocation.enum';
import { STAT_REFERENCE_DAO, type StatReferenceDao } from '../dao/stat-reference.dao';
import { TALENT_TREE_DAO, type TalentTreeDao } from '../dao/talent-tree.dao';
import { toTalentTree } from './talent-tree.mapper';

export type TalentTreeNodeType = {
  gameKey: string;
  name: string;
  tier: number;
  col: number;
  kind: string;
  cost: number;
  maxRank: number;
  /** ANY-of: one ranked entry unlocks the node. */
  requires: string[];
  effects: { effectKey: string; value: number; isPerRank: boolean }[];
};

export type TalentTreeCatalogType = {
  vocation: Vocation;
  /** Every node at its max rank — what a full unlock would cost. */
  fullCost: number;
  nodes: TalentTreeNodeType[];
};

/**
 * A vocation's tree with the per-rank effects attached, so a client can render and price a tree
 * without holding game data of its own.
 *
 * Two DAOs rather than one join: nodes and effects are read by different callers at different
 * times — the evaluation path prices an allocation without ever touching effects — and composing
 * them here is what earns this a use case instead of a pass-through on the controller.
 */
@Injectable()
export class GetTalentTreeUseCase {
  constructor(
    @Inject(TALENT_TREE_DAO) private readonly talentTreeDao: TalentTreeDao,
    @Inject(STAT_REFERENCE_DAO) private readonly statReferenceDao: StatReferenceDao,
  ) {}

  async execute(vocation: Vocation): Promise<TalentTreeCatalogType> {
    const rows = await this.talentTreeDao.listNodes(vocation);
    const tree = toTalentTree(vocation, rows);

    const effects = await this.statReferenceDao.findTalentEffects(rows.map((node) => node.gameKey));

    return {
      vocation,
      fullCost: tree.fullCost,
      nodes: rows.map((node) => ({
        gameKey: node.gameKey,
        name: node.name,
        tier: node.tier,
        col: node.col,
        kind: node.kind,
        cost: node.cost,
        maxRank: node.maxRank,
        requires: node.requires,
        effects: effects
          .filter((effect) => effect.nodeGameKey === node.gameKey)
          .map(({ effectKey, value, isPerRank }) => ({ effectKey, value, isPerRank })),
      })),
    };
  }
}
