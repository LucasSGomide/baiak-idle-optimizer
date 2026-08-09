import { ApiProperty } from '@nestjs/swagger';

import type { BossRarity } from '../../../domain/value-object/boss-rarity.enum';
import type { Element } from '../../../domain/value-object/element.enum';
import type { EquipSlot } from '../../../domain/value-object/equip-slot.enum';
import type { ItemType } from '../../../domain/value-object/item-type.enum';
import type { Tier } from '../../../domain/value-object/tier.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  ApiBossRarityProperty,
  ApiElementArrayProperty,
  ApiElementProperty,
  ApiEquipSlotProperty,
  ApiItemTypeArrayProperty,
  ApiTierProperty,
  ApiVocationArrayProperty,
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

/**
 * The `/1000` denominator is **derived from the seeded data, not stated by the game** — no wiki page
 * documents loot chance and `server-config.json` carries no loot rate. Of the 5,311 rows in
 * `monsters.json`, 344 sit at exactly `100000` and every one of them is a guaranteed coin drop;
 * nothing lands between `100001` and the single non-boss outlier. Boss loot maxes at `100000`.
 */
const DROP_PERCENT_HINT =
  'chance / 1000. The denominator is derived from the seeded data, not documented by the game: ' +
  'the 344 rows at exactly 100000 are all guaranteed coin drops, so 100000 is 100%';

export class BossLootResponseDto {
  @ApiProperty({
    example: 'falcon shield',
    description: 'The raw display name the game ships — the loot key `monster_loot` stores',
  })
  itemKey!: string;

  @ApiProperty({
    example: 600,
    description: 'Lower is rarer. The source figure, kept so `dropPercent` stays inspectable',
  })
  chance!: number;

  @ApiProperty({ example: 0.6, description: DROP_PERCENT_HINT })
  dropPercent!: number;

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
 * The tuple annotation is load-bearing: `@ApiProperty` takes `[Function]`, and both `as const` and
 * plain inference widen `[String]` into something it rejects.
 */
const NULLABLE_STRING_ARRAY: { type: [Function]; nullable: true } = {
  type: [String],
  nullable: true,
};

export class BossLootItemAttrResponseDto {
  @ApiProperty({ example: 'skills.melee', description: 'The dotted path in the source stat block' })
  key!: string;

  @ApiProperty({ example: 3 })
  value!: number;
}

/**
 * What a loot key resolves to in the item catalog. Almost every field is nullable, because one table
 * holds gear, coins, potions and materials alike — 330 of the 754 carry a `value` and nothing else.
 * Null is "this item has nothing to say here", so the screen can leave a section out rather than
 * print a labelled blank.
 */
export class BossLootItemResponseDto {
  @ApiProperty({
    example: 'falcon shield',
    description: 'Matches `itemKey` on every loot row that drops it',
  })
  gameKey!: string;

  @ApiEquipSlotProperty({
    nullable: true,
    description: 'Null on anything that is not equipment — a coin, a potion, a crafting material',
  })
  slot!: EquipSlot | null;

  @ApiItemTypeArrayProperty({
    description:
      'What the item is, in the words a filter uses — `slot`, `wt` and `vocs` resolved into one ' +
      'answer. Usually a single entry; a wand a druid can also hold is both a `wand` and a `rod`. ' +
      'Anything without a slot is `sellable`. Never empty',
  })
  itemTypes!: ItemType[];

  @ApiTierProperty({
    nullable: true,
    description: 'The rarity the catalog fixes the item at. Null when the game defines none',
  })
  tier!: Tier | null;

  @ApiVocationArrayProperty({
    nullable: true,
    description:
      'The vocations that can use it. Null on an equippable item means any vocation can — it is ' +
      'not the same as the item having no slot at all',
  })
  vocs!: Vocation[] | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 100, description: 'The level required to equip it' })
  level!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 55 })
  atk!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 38 })
  def!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'sword',
    description:
      'Weapon type — one of `sword`, `axe`, `club`, `distance`, `wand`, `fist`. Null on the 9,008 ' +
      'catalog entries that are not weapons. It is which skill the weapon trains, not a weight',
  })
  wt!: string | null;

  @ApiProperty({ type: Boolean, nullable: true, example: false })
  twoHanded!: boolean | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 5, description: 'Set on ranged weapons only' })
  range!: number | null;

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 1,
    description: 'Gold value — on the 330 coins, potions and materials this is the only field set',
  })
  value!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 2, description: 'How many imbuements it takes' })
  imbSlots!: number | null;

  @ApiProperty({
    ...NULLABLE_STRING_ARRAY,
    example: ['damage', 'protection'],
    description: 'Which imbuement categories those slots accept',
  })
  imbCats!: string[] | null;

  @ApiProperty({
    type: [BossLootItemAttrResponseDto],
    description: '`absorb.*`, `skills.*` and `bonus.*` flattened. Empty, never absent',
  })
  attrs!: BossLootItemAttrResponseDto[];
}

/**
 * All 96 standalone bosses in one response. The screen filters and sorts in memory, so there is no
 * query parameter and no pagination — one Tanstack Query cache entry of roughly 200KB.
 */
export class BossCatalogResponseDto {
  @ApiProperty({ type: [BossResponseDto] })
  bosses!: BossResponseDto[];

  @ApiProperty({
    type: [BossLootItemResponseDto],
    description:
      'Every item any of the bosses drops, deduped and ordered by `gameKey` — 754 rows against ' +
      '2,498 loot rows, so a loot row names its key and the client looks it up here',
  })
  items!: BossLootItemResponseDto[];
}
