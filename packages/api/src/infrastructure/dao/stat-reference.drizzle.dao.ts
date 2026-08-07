import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';

import { imbuement } from '../../config/database/schemas/imbuement.schema';
import { item, itemAttr } from '../../config/database/schemas/item.schema';
import { rarityAttribute } from '../../config/database/schemas/rarity-attribute.schema';
import { talentNode, talentNodeEffect } from '../../config/database/schemas/talent-node.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type {
  ImbuementEffectReadModel,
  ItemBaseStatReadModel,
  RarityAttributeReadModel,
  StatReferenceDao,
  TalentEffectReadModel,
} from '../../application/dao/stat-reference.dao';

@Injectable()
export class DrizzleStatReferenceDao implements StatReferenceDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async findTalentEffects(nodeGameKeys: string[]): Promise<TalentEffectReadModel[]> {
    if (nodeGameKeys.length === 0) return [];

    return this.handle
      .select({
        nodeGameKey: talentNode.gameKey,
        effectKey: talentNodeEffect.effectKey,
        value: talentNodeEffect.value,
        isPerRank: talentNodeEffect.isPerRank,
      })
      .from(talentNodeEffect)
      .innerJoin(talentNode, eq(talentNodeEffect.nodeId, talentNode.id))
      .where(inArray(talentNode.gameKey, nodeGameKeys));
  }

  async findRarityAttributes(gameIds: number[]): Promise<RarityAttributeReadModel[]> {
    if (gameIds.length === 0) return [];

    return this.handle
      .select({
        gameId: rarityAttribute.gameId,
        name: rarityAttribute.name,
        perLevel: rarityAttribute.perLevel,
      })
      .from(rarityAttribute)
      .where(inArray(rarityAttribute.gameId, gameIds));
  }

  /**
   * Resolved on `game_key`, which encodes the tier — `strike:powerful` is its own row carrying 40,
   * so nothing here does tier arithmetic.
   */
  async findImbuementEffects(gameKeys: string[]): Promise<ImbuementEffectReadModel[]> {
    if (gameKeys.length === 0) return [];

    return this.handle
      .select({
        gameKey: imbuement.gameKey,
        effectKey: imbuement.effectKey,
        value: imbuement.value,
        bonusEffectKey: imbuement.bonusEffectKey,
        bonusValue: imbuement.bonusValue,
      })
      .from(imbuement)
      .where(inArray(imbuement.gameKey, gameKeys));
  }

  /**
   * The flattened `item_attr` rows (`absorb.energy`, `skills.melee`, `bonus.critChance`) plus the
   * scalar `atk` / `def` columns — the base stats a worn piece contributes regardless of rolls.
   */
  async findItemBaseStats(itemGameKeys: string[]): Promise<ItemBaseStatReadModel[]> {
    if (itemGameKeys.length === 0) return [];

    const attrRows = await this.handle
      .select({
        itemGameKey: item.gameKey,
        statKey: itemAttr.attrKey,
        value: itemAttr.value,
      })
      .from(itemAttr)
      .innerJoin(item, eq(itemAttr.itemId, item.id))
      .where(inArray(item.gameKey, itemGameKeys));

    const scalarRows = await this.handle
      .select({ itemGameKey: item.gameKey, atk: item.atk, def: item.def })
      .from(item)
      .where(inArray(item.gameKey, itemGameKeys));

    const scalars = scalarRows.flatMap((row) => {
      const stats: ItemBaseStatReadModel[] = [];
      if (row.atk !== null)
        stats.push({ itemGameKey: row.itemGameKey, statKey: 'atk', value: row.atk });
      if (row.def !== null)
        stats.push({ itemGameKey: row.itemGameKey, statKey: 'def', value: row.def });
      return stats;
    });

    return [...attrRows, ...scalars];
  }
}
