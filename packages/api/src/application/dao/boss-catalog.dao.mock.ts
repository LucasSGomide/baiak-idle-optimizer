import { BossRarity } from '../../domain/value-object/boss-rarity.enum';
import { Element } from '../../domain/value-object/element.enum';
import { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import { Tier } from '../../domain/value-object/tier.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type { BossCatalogItemReadModel, BossLootItemReadModel } from './boss-catalog.dao';

/** Every element at zero — the 61 bosses that declare no negative resist look exactly like this. */
export const mockFlatResists = Object.values(Element).map((element) => ({ element, value: 0 }));

/**
 * Grand Master Oberon, the one boss whose numbers are checked against the in-game bosstiary:
 * 60,000 base HP reads as 270,000 there.
 */
export function mockBossCatalogItem(
  overrides?: Partial<BossCatalogItemReadModel>,
): BossCatalogItemReadModel {
  return {
    bossId: 1,
    gameKey: 'grand_master_oberon',
    name: 'Grand Master Oberon',
    minLevel: 100,
    rarity: BossRarity.ARCHFOE,
    summonCount: 4,
    baseHp: 60_000,
    exp: 30_000,
    dmgMin: 400,
    dmgMax: 900,
    abilityElements: ['physical', 'healing', 'holy'],
    resists: mockFlatResists,
    loot: [
      { itemKey: 'falcon shield', chance: 600, maxAmount: null },
      { itemKey: 'gold coin', chance: 65_300, maxAmount: 100 },
    ],
    summons: [
      { position: 0, monsterId: 2, gameKey: 'falcon_knight', name: 'Falcon Knight' },
      { position: 1, monsterId: 3, gameKey: 'falcon_paladin', name: 'Falcon Paladin' },
    ],
    ...overrides,
  };
}

/** A shield: the shape of the 424 loot items that are gear and fill every section. */
export function mockBossLootItem(
  overrides?: Partial<BossLootItemReadModel>,
): BossLootItemReadModel {
  return {
    gameKey: 'falcon shield',
    slot: EquipSlot.SHIELD,
    tier: Tier.LEGENDARY,
    vocs: [Vocation.KNIGHT],
    level: 100,
    atk: null,
    def: 38,
    // A shield is not a weapon, so it has no weapon type.
    wt: null,
    twoHanded: false,
    range: null,
    value: 50_000,
    imbSlots: 2,
    imbCats: ['protection'],
    attrs: [
      { key: 'absorb.physical', value: 5 },
      { key: 'skills.shielding', value: 3 },
    ],
    ...overrides,
  };
}

/** A coin: the shape of the 330 loot items carrying a `value` and nothing else. */
export function mockBossLootCoin(
  overrides?: Partial<BossLootItemReadModel>,
): BossLootItemReadModel {
  return mockBossLootItem({
    gameKey: 'gold coin',
    slot: null,
    tier: null,
    vocs: null,
    level: null,
    def: null,
    wt: null,
    twoHanded: null,
    value: 1,
    imbSlots: null,
    imbCats: null,
    attrs: [],
    ...overrides,
  });
}
