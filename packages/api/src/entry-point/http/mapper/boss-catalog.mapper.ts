import type {
  BossCatalogItemReadModel,
  BossLootReadModel,
  BossSummonReadModel,
} from '../../../application/dao/boss-catalog.dao';
import { effectiveBossHp, toDealtElements } from '../../../domain/value-object/boss-stats.vo';
import {
  BossCatalogResponseDto,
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

export function toBossCatalogResponse(items: BossCatalogItemReadModel[]): BossCatalogResponseDto {
  const dto = new BossCatalogResponseDto();
  dto.bosses = items.map(toBossResponse);

  return dto;
}
