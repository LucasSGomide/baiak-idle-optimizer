import { ApiProperty } from '@nestjs/swagger';

import type { BossRarity } from '../../../domain/value-object/boss-rarity.enum';
import type { Element } from '../../../domain/value-object/element.enum';
import {
  ApiBossRarityProperty,
  ApiElementArrayProperty,
  ApiElementProperty,
} from '../decorator/api-enums.decorator';

/**
 * Nullable numbers state their `type` (gotcha #7): `nullable: true` alone makes Nest emit
 * `"type": "object"` and Orval turns that into an index signature on the web side.
 */
const NULLABLE_NUMBER = { type: Number, nullable: true } as const;

export class BossResistResponseDto {
  @ApiElementProperty()
  element!: Element;

  @ApiProperty({
    example: -25,
    description: 'Positive is resistant, negative is vulnerable — never clamped to zero',
  })
  value!: number;
}

export class BossLootResponseDto {
  @ApiProperty({
    example: 'falcon shield',
    description: 'The raw display name the game ships — never joined to the item catalog',
  })
  itemKey!: string;

  @ApiProperty({ example: 600, description: 'Lower is rarer' })
  chance!: number;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 12, description: 'Null when the drop is a single' })
  maxAmount!: number | null;
}

export class BossSummonResponseDto {
  @ApiProperty({ example: 0, description: 'Source order of the boss’s summon list' })
  position!: number;

  @ApiProperty({ example: 42 })
  monsterId!: number;

  @ApiProperty({ example: 'falcon_knight' })
  gameKey!: string;

  @ApiProperty({ example: 'Falcon Knight' })
  name!: string;
}

export class BossResponseDto {
  @ApiProperty({ example: 1 })
  bossId!: number;

  @ApiProperty({ example: 'grand_master_oberon' })
  gameKey!: string;

  @ApiProperty({ example: 'Grand Master Oberon' })
  name!: string;

  @ApiProperty({ example: 100, description: 'The level the game unlocks the boss at' })
  minLevel!: number;

  @ApiBossRarityProperty()
  rarity!: BossRarity;

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 4,
    description: 'How many summons the boss keeps alive. Null on the 93 that summon nothing',
  })
  summonCount!: number | null;

  @ApiProperty({
    example: 60_000,
    description: 'HP as the game bundle states it — kept so the multiplication stays inspectable',
  })
  baseHp!: number;

  @ApiProperty({
    example: 270_000,
    description:
      'Base HP times BOSS_HP_FACTOR (4.5), which matches the in-game bosstiary on the one boss ' +
      'it has been read against. Roadmap 12 replaces the factor with a measured model',
  })
  effectiveHp!: number;

  @ApiProperty({
    example: 30_000,
    description: 'Unmultiplied — boss exp is 100% in the server’s multiplier table',
  })
  exp!: number;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 400 })
  dmgMin!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 900 })
  dmgMax!: number | null;

  @ApiElementArrayProperty()
  deals!: Element[];

  @ApiProperty({ type: [BossResistResponseDto], description: 'All seven, always' })
  resists!: BossResistResponseDto[];

  @ApiProperty({
    type: [BossLootResponseDto],
    description: 'The full table, ordered `chance asc, itemKey asc` — rarest first, deterministic',
  })
  loot!: BossLootResponseDto[];

  @ApiProperty({
    type: [BossSummonResponseDto],
    description: 'Empty on the 93 that summon nothing',
  })
  summons!: BossSummonResponseDto[];
}

/**
 * All 96 standalone bosses in one response. The screen filters and sorts in memory, so there is no
 * query parameter and no pagination — one Tanstack Query cache entry of roughly 200KB.
 */
export class BossCatalogResponseDto {
  @ApiProperty({ type: [BossResponseDto] })
  bosses!: BossResponseDto[];
}
