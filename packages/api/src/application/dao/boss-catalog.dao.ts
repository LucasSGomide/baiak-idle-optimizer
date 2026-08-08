import type { BossRarity } from '../../domain/value-object/boss-rarity.enum';
import type { Element } from '../../domain/value-object/element.enum';
import type { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import type { Tier } from '../../domain/value-object/tier.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The whole standalone-boss catalog, read in one go: 96 bosses with the monster stats, resists,
 * ability elements, loot and summons a card needs. The screen filters and sorts in memory, so there
 * is no query parameter and no pagination — the payload is bounded at ~200KB and known.
 *
 * Read-only by construction. Nothing writes a boss outside the seeder, so this is a DAO and never a
 * repository method (non-negotiable 7).
 */

export const BOSS_CATALOG_DAO = Symbol('BossCatalogDao');

export interface BossResistReadModel {
  element: Element;
  value: number;
}

export interface BossLootReadModel {
  /** The raw display name. Resolves to an `item.game_key` — see `listLootItems`. */
  itemKey: string;
  /** Lower is rarer. Ties are frequent, so the caller orders by `item_key` after it. */
  chance: number;
  maxAmount: number | null;
}

export interface BossSummonReadModel {
  position: number;
  monsterId: number;
  gameKey: string;
  name: string;
}

export interface BossCatalogItemReadModel {
  bossId: number;
  /** The boss's `game_key`, which is also its monster's. */
  gameKey: string;
  name: string;
  minLevel: number;
  rarity: BossRarity;
  /** Stated on the 3 bosses that summon, null on the other 93. */
  summonCount: number | null;
  /** HP as `monsters.json` states it — the caller scales it, and both numbers ship. */
  baseHp: number;
  exp: number;
  dmgMin: number | null;
  dmgMax: number | null;
  /**
   * Every element named in the monster's ability blob, verbatim and including `healing` — dropping
   * it is a domain rule, not a query one.
   */
  abilityElements: string[];
  /** Exactly seven rows — the element set is closed and `monster_resist` enforces it. */
  resists: BossResistReadModel[];
  /** Ordered `chance asc, item_key asc`. Returned in full; the screen decides how much to show. */
  loot: BossLootReadModel[];
  /** Empty on the 93 bosses that summon nothing — never absent. */
  summons: BossSummonReadModel[];
}

/** One flattened `item_attr` row: the dotted path in the source block and its number. */
export interface BossLootItemAttrReadModel {
  key: string;
  value: number;
}

/**
 * An item a boss can drop. Every one of the 754 distinct boss loot keys resolves to an `item` row —
 * 0 misses — so this is a plain join rather than a lookup that can fail.
 *
 * Nearly every field is nullable because the catalog is one table for coins, potions, materials and
 * gear alike: 330 of the 754 carry a `value` and nothing else. Null means "the item has nothing to
 * say here", which is what lets the screen leave the section out instead of printing a blank label.
 */
export interface BossLootItemReadModel {
  /** `item.game_key`, which is what `monster_loot.item_key` holds. */
  gameKey: string;
  slot: EquipSlot | null;
  tier: Tier | null;
  vocs: Vocation[] | null;
  level: number | null;
  atk: number | null;
  def: number | null;
  /** Weapon type: `sword`, `axe`, `club`, `distance`, `wand`, `fist`. Null on anything else. */
  wt: string | null;
  twoHanded: boolean | null;
  range: number | null;
  /** Gold value. The only field the 330 coins, potions and materials carry. */
  value: number | null;
  imbSlots: number | null;
  imbCats: string[] | null;
  /**
   * `absorb.*`, `skills.*`, `bonus.*` flattened. Read from `item_attr` rather than the jsonb columns
   * the same numbers also live in — those rows are already dotted-path key/value, so neither side
   * walks a blob. Empty, never absent.
   */
  attrs: BossLootItemAttrReadModel[];
}

export interface BossCatalogDao {
  /** All 96, ordered `min_level asc, name asc` — the order the grid renders in. */
  listBosses(): Promise<BossCatalogItemReadModel[]>;

  /**
   * One row per distinct loot key across all 96 bosses, ordered `game_key asc`. Deduped rather than
   * inlined per loot row: 754 items against 2,498 loot rows, so inlining would repeat them more
   * than three times over for ~138KB of payload that the caller looks up by key instead.
   */
  listLootItems(): Promise<BossLootItemReadModel[]>;
}
