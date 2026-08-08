import { Inject, Injectable } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';

import type {
  BossCatalogDao,
  BossCatalogItemReadModel,
  BossLootItemAttrReadModel,
  BossLootItemReadModel,
  BossLootReadModel,
  BossSummonReadModel,
} from '../../application/dao/boss-catalog.dao';
import { boss, bossSummon } from '../../config/database/schemas/boss.schema';
import { item, itemAttr } from '../../config/database/schemas/item.schema';
import { monster, monsterLoot, monsterResist } from '../../config/database/schemas/monster.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { BossRarity } from '../../domain/value-object/boss-rarity.enum';
import type { Element } from '../../domain/value-object/element.enum';
import type { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import type { Tier } from '../../domain/value-object/tier.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * `monster.abilities` is the source blob held verbatim. Only the element names are read here — what
 * counts as damage is a domain rule, so `healing` and anything else outside the seven survives the
 * query and is dropped downstream.
 */
function toAbilityElements(abilities: unknown): string[] {
  if (!Array.isArray(abilities)) return [];

  return abilities.flatMap((entry) => {
    const element =
      typeof entry === 'object' && entry !== null && !Array.isArray(entry)
        ? (entry as Record<string, unknown>)['element']
        : undefined;

    return typeof element === 'string' ? [element] : [];
  });
}

function groupBy<T>(rows: T[], key: (row: T) => number): Map<number, T[]> {
  const grouped = new Map<number, T[]>();

  for (const row of rows) {
    const bucket = grouped.get(key(row));

    if (bucket === undefined) grouped.set(key(row), [row]);
    else bucket.push(row);
  }

  return grouped;
}

/**
 * The standalone-boss catalog in four flat reads joined in memory, rather than one wide join that
 * would multiply 96 bosses by 7 resists by up to 65 loot rows. Read-only — no repository
 * counterpart and no aggregate to load (non-negotiable 7).
 */
@Injectable()
export class DrizzleBossCatalogDao implements BossCatalogDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async listBosses(): Promise<BossCatalogItemReadModel[]> {
    const rows = await this.handle
      .select({
        bossId: boss.id,
        gameKey: boss.gameKey,
        name: monster.name,
        minLevel: boss.minLevel,
        rarity: boss.rarity,
        summonCount: boss.summonCount,
        monsterId: boss.monsterId,
        baseHp: monster.hp,
        exp: monster.exp,
        dmgMin: monster.dmgMin,
        dmgMax: monster.dmgMax,
        abilities: monster.abilities,
      })
      .from(boss)
      .innerJoin(monster, eq(monster.id, boss.monsterId))
      .orderBy(asc(boss.minLevel), asc(monster.name));

    const monsterIds = rows.map((row) => row.monsterId);
    const [resists, loot, summons] = await Promise.all([
      this.findResists(monsterIds),
      this.findLoot(monsterIds),
      this.findSummons(),
    ]);

    return rows.map((row) => ({
      bossId: row.bossId,
      gameKey: row.gameKey,
      name: row.name,
      minLevel: row.minLevel,
      rarity: row.rarity as BossRarity,
      summonCount: row.summonCount,
      baseHp: row.baseHp,
      exp: row.exp,
      dmgMin: row.dmgMin,
      dmgMax: row.dmgMax,
      abilityElements: toAbilityElements(row.abilities),
      resists: (resists.get(row.monsterId) ?? []).map((resist) => ({
        element: resist.element as Element,
        value: resist.value,
      })),
      loot: loot.get(row.monsterId) ?? [],
      summons: summons.get(row.bossId) ?? [],
    }));
  }

  private async findResists(monsterIds: number[]) {
    if (monsterIds.length === 0) return new Map<number, { element: string; value: number }[]>();

    const rows = await this.handle
      .select({
        monsterId: monsterResist.monsterId,
        element: monsterResist.element,
        value: monsterResist.value,
      })
      .from(monsterResist)
      .where(inArray(monsterResist.monsterId, monsterIds));

    return groupBy(rows, (row) => row.monsterId);
  }

  /**
   * Ordered `chance asc, item_key asc` in the database. The tiebreak is what makes "rarest first"
   * deterministic — Dragon Pack alone has four items at 600.
   */
  private async findLoot(monsterIds: number[]): Promise<Map<number, BossLootReadModel[]>> {
    if (monsterIds.length === 0) return new Map();

    const rows = await this.handle
      .select({
        monsterId: monsterLoot.monsterId,
        itemKey: monsterLoot.itemKey,
        chance: monsterLoot.chance,
        maxAmount: monsterLoot.maxAmount,
      })
      .from(monsterLoot)
      .where(inArray(monsterLoot.monsterId, monsterIds))
      .orderBy(asc(monsterLoot.chance), asc(monsterLoot.itemKey));

    return groupBy(rows, (row) => row.monsterId);
  }

  /**
   * The distinct loot keys the 96 bosses reference, resolved against `item`. The `in` list is a
   * subquery rather than a join back onto `monster_loot`, which would return the item once per boss
   * that drops it — the whole point of this read is that it is deduped.
   */
  async listLootItems(): Promise<BossLootItemReadModel[]> {
    const droppedKeys = this.handle
      .selectDistinct({ itemKey: monsterLoot.itemKey })
      .from(monsterLoot)
      .innerJoin(boss, eq(boss.monsterId, monsterLoot.monsterId));

    const rows = await this.handle
      .select({
        id: item.id,
        gameKey: item.gameKey,
        slot: item.slot,
        tier: item.tier,
        vocs: item.vocs,
        level: item.level,
        atk: item.atk,
        def: item.def,
        wt: item.wt,
        twoHanded: item.twoHanded,
        range: item.range,
        value: item.value,
        imbSlots: item.imbSlots,
        imbCats: item.imbCats,
      })
      .from(item)
      .where(inArray(item.gameKey, droppedKeys))
      .orderBy(asc(item.gameKey));

    const attrs = await this.findItemAttrs(rows.map((row) => row.id));

    return rows.map((row) => ({
      gameKey: row.gameKey,
      slot: row.slot as EquipSlot | null,
      tier: row.tier as Tier | null,
      vocs: row.vocs as Vocation[] | null,
      level: row.level,
      atk: row.atk,
      def: row.def,
      wt: row.wt,
      twoHanded: row.twoHanded,
      range: row.range,
      value: row.value,
      imbSlots: row.imbSlots,
      imbCats: row.imbCats,
      attrs: attrs.get(row.id) ?? [],
    }));
  }

  private async findItemAttrs(
    itemIds: number[],
  ): Promise<Map<number, BossLootItemAttrReadModel[]>> {
    if (itemIds.length === 0) return new Map();

    const rows = await this.handle
      .select({ itemId: itemAttr.itemId, key: itemAttr.attrKey, value: itemAttr.value })
      .from(itemAttr)
      .where(inArray(itemAttr.itemId, itemIds))
      .orderBy(asc(itemAttr.attrKey));

    return groupBy(rows, (row) => row.itemId);
  }

  private async findSummons(): Promise<Map<number, BossSummonReadModel[]>> {
    const rows = await this.handle
      .select({
        bossId: bossSummon.bossId,
        position: bossSummon.position,
        monsterId: bossSummon.monsterId,
        gameKey: monster.gameKey,
        name: monster.name,
      })
      .from(bossSummon)
      .innerJoin(monster, eq(monster.id, bossSummon.monsterId))
      .orderBy(asc(bossSummon.position));

    return groupBy(rows, (row) => row.bossId);
  }
}
