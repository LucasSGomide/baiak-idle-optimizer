import type {
  BossCatalogItemReadModel,
  BossLootItemReadModel,
  BossLootReadModel,
  BossSummonReadModel,
} from '../../../application/dao/boss-catalog.dao';
import { effectiveBossHp, toDealtElements } from '../../../domain/value-object/boss-stats.vo';
import { itemTypesFor } from '../../../domain/value-object/item-type.enum';
import {
  BossCatalogResponseDto,
  BossLootItemAttrResponseDto,
  BossLootItemResponseDto,
  BossLootResponseDto,
  BossResistResponseDto,
  BossResponseDto,
  BossSummonResponseDto,
} from '../dto/boss-catalog-response.dto';

/**
 * Read model → response DTO, in `entry-point/http/mapper/` rather than a static `from()` on the DTO
 * (architecture-api.md, OpenAPI).
 *
 * The two things the DAO deliberately did not decide are decided here, from the domain: which
 * ability elements count as damage, and what the base HP scales to. Both are rules, not queries.
 */

/** See `DROP_PERCENT_HINT` — inferred from the seeded data, not from a rule the game states. */
const CHANCE_PER_PERCENT = 1_000;

function toLoot(loot: BossLootReadModel): BossLootResponseDto {
  const dto = new BossLootResponseDto();
  dto.itemKey = loot.itemKey;
  dto.chance = loot.chance;
  dto.dropPercent = loot.chance / CHANCE_PER_PERCENT;
  dto.maxAmount = loot.maxAmount;

  return dto;
}

function toSummon(summon: BossSummonReadModel): BossSummonResponseDto {
  const dto = new BossSummonResponseDto();
  dto.position = summon.position;
  dto.monsterId = summon.monsterId;
  dto.gameKey = summon.gameKey;
  dto.name = summon.name;

  return dto;
}

export function toBossResponse(item: BossCatalogItemReadModel): BossResponseDto {
  const dto = new BossResponseDto();
  dto.bossId = item.bossId;
  dto.gameKey = item.gameKey;
  dto.name = item.name;
  dto.minLevel = item.minLevel;
  dto.rarity = item.rarity;
  dto.summonCount = item.summonCount;
  dto.baseHp = item.baseHp;
  dto.effectiveHp = effectiveBossHp(item.baseHp);
  // Unmultiplied on purpose: boss exp is 100% in `adminConfig.monsterMult`.
  dto.exp = item.exp;
  dto.dmgMin = item.dmgMin;
  dto.dmgMax = item.dmgMax;
  dto.deals = toDealtElements(item.abilityElements);
  dto.resists = item.resists.map((resist) => {
    const resistDto = new BossResistResponseDto();
    resistDto.element = resist.element;
    resistDto.value = resist.value;

    return resistDto;
  });
  dto.loot = item.loot.map(toLoot);
  dto.summons = item.summons.map(toSummon);

  return dto;
}

export function toBossLootItemResponse(item: BossLootItemReadModel): BossLootItemResponseDto {
  const dto = new BossLootItemResponseDto();
  dto.gameKey = item.gameKey;
  dto.slot = item.slot;
  // Here rather than in the DAO's SQL: what an item *is* reads three columns and one game rule —
  // a druid's wand is a rod — and a rule is the domain's, not the query's.
  dto.itemTypes = itemTypesFor(item);
  dto.tier = item.tier;
  dto.vocs = item.vocs;
  dto.level = item.level;
  dto.atk = item.atk;
  dto.def = item.def;
  dto.wt = item.wt;
  dto.twoHanded = item.twoHanded;
  dto.range = item.range;
  dto.value = item.value;
  dto.imbSlots = item.imbSlots;
  dto.imbCats = item.imbCats;
  // Field by field rather than a spread: the DAO row carries the surrogate `item_id` it was
  // grouped by, and the response contract is not a database row (gotcha #3).
  dto.attrs = item.attrs.map((attr) => {
    const attrDto = new BossLootItemAttrResponseDto();
    attrDto.key = attr.key;
    attrDto.value = attr.value;

    return attrDto;
  });

  return dto;
}

export function toBossCatalogResponse(
  bosses: BossCatalogItemReadModel[],
  lootItems: BossLootItemReadModel[],
): BossCatalogResponseDto {
  const dto = new BossCatalogResponseDto();
  dto.bosses = bosses.map(toBossResponse);
  dto.items = lootItems.map(toBossLootItemResponse);

  return dto;
}
