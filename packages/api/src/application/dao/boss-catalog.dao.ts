import type { BossRarity } from '../../domain/value-object/boss-rarity.enum';
import type { Element } from '../../domain/value-object/element.enum';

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
  /** The raw display name — `monster_loot.item_key` is never joined to `item`. */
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

export interface BossCatalogDao {
  /** All 96, ordered `min_level asc, name asc` — the order the grid renders in. */
  listBosses(): Promise<BossCatalogItemReadModel[]>;
}
