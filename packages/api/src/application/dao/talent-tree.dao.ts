import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The seeded talent trees, read-only and shaped for the cost model — `cost`, `maxRank`, `kind` and
 * `requires` are exactly what `TalentTree` is built from.
 *
 * Per-rank effects deliberately live on `StatReferenceDao.findTalentEffects`: they are what a stat
 * vector is summed from, not what an allocation is priced or validated by, and joining them here
 * would make every legality check pay for rows it never reads.
 */

export const TALENT_TREE_DAO = Symbol('TalentTreeDao');

export interface TalentTreeNodeReadModel {
  gameKey: string;
  vocation: Vocation;
  name: string;
  /** Row and column in the tree's grid — presentation, carried so a client can render it. */
  tier: number;
  col: number;
  /** `small` (cost accumulates per rank) or `notable` (flat, single rank). */
  kind: string;
  cost: number;
  maxRank: number;
  /** Sibling node game keys. ANY-of: one ranked entry unlocks the node. */
  requires: string[];
}

export interface TalentTreeDao {
  /** Every vocation's nodes when `vocation` is omitted, ordered by vocation then game key. */
  listNodes(vocation?: Vocation): Promise<TalentTreeNodeReadModel[]>;
}
