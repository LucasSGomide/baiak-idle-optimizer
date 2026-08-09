import type {
  BossCatalogResponseDto,
  BossLootItemAttrResponseDto,
  BossLootItemResponseDto,
  BossLootResponseDto,
  BossRarity,
  BossResistResponseDto,
  BossResponseDto,
  BossSummonResponseDto,
  Element,
  ItemType,
  Vocation,
} from '@/api/generated/model';

/**
 * Same reasoning as the planner feature's type file: a component renders from props and may not
 * import the generated client itself (architecture-web.md, Enforced rules 2). Aliasing the contract
 * here keeps it typed by the API, so a contract change fails the typecheck rather than the tests.
 */
export type BossCatalog = BossCatalogResponseDto;
export type Boss = BossResponseDto;
export type BossResist = BossResistResponseDto;
export type BossLoot = BossLootResponseDto;
export type BossLootItem = BossLootItemResponseDto;
export type BossLootItemAttr = BossLootItemAttrResponseDto;
export type BossSummon = BossSummonResponseDto;
export type Rarity = BossRarity;
export type BossElement = Element;
/** What an item is, as the API classified it — the front-end never decides this (see task 01). */
export type BossItemType = ItemType;
export type BossVocation = Vocation;
