/**
 * The reference values stat flattening multiplies against — talent effect definitions, rarity
 * attribute per-level values and item base stats. Read-only, shaped for the computation.
 */

export const STAT_REFERENCE_DAO = Symbol('StatReferenceDao');

export interface TalentEffectReadModel {
  nodeGameKey: string;
  effectKey: string;
  value: number;
  /** True: contributes `value × rank` (smalls). False: contributes once (notables). */
  isPerRank: boolean;
}

export interface RarityAttributeReadModel {
  /** The game's numeric attribute id — what a snapshot's equipment attributes carry. */
  gameId: number;
  name: string;
  perLevel: number;
}

export interface ItemBaseStatReadModel {
  itemGameKey: string;
  /** The dotted path from the item's stat blocks (`absorb.energy`, `skills.melee`) or a scalar. */
  statKey: string;
  value: number;
}

export interface StatReferenceDao {
  findTalentEffects(nodeGameKeys: string[]): Promise<TalentEffectReadModel[]>;
  findRarityAttributes(gameIds: number[]): Promise<RarityAttributeReadModel[]>;
  findItemBaseStats(itemGameKeys: string[]): Promise<ItemBaseStatReadModel[]>;
}
