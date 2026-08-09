import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  mockBossCatalogItem,
  mockBossLootCoin,
  mockBossLootItem,
} from '../../../application/dao/boss-catalog.dao.mock';
import { Element } from '../../../domain/value-object/element.enum';
import { EquipSlot } from '../../../domain/value-object/equip-slot.enum';
import { ItemType } from '../../../domain/value-object/item-type.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  toBossCatalogResponse,
  toBossLootItemResponse,
  toBossResponse,
} from './boss-catalog.mapper';

function makeSut() {
  return { sut: toBossResponse, mockItem: mockBossCatalogItem() };
}

describe('toBossResponse', () => {
  it('should return effective HP alongside the base HP it was derived from', () => {
    const { sut, mockItem } = makeSut();

    expect(sut(mockItem)).toMatchObject({ baseHp: 60_000, effectiveHp: 270_000 });
  });

  it('should leave exp unmultiplied — boss exp is 100% in the server’s table', () => {
    const { sut, mockItem } = makeSut();

    expect(sut({ ...mockItem, exp: 30_000 }).exp).toBe(30_000);
  });

  it('should exclude healing from the dealt elements', () => {
    const { sut, mockItem } = makeSut();

    expect(sut(mockItem).deals).toEqual([Element.PHYSICAL, Element.HOLY]);
  });

  it('should give a boss whose only abilities are healing an empty dealt list', () => {
    const { sut, mockItem } = makeSut();

    expect(sut({ ...mockItem, abilityElements: ['healing'] }).deals).toEqual([]);
  });

  it('should give a boss with no summons an empty list rather than dropping it', () => {
    const { sut, mockItem } = makeSut();

    expect(sut({ ...mockItem, summons: [], summonCount: null })).toMatchObject({
      gameKey: 'grand_master_oberon',
      summons: [],
      summonCount: null,
    });
  });

  it('should carry the loot through in the order the DAO returned it', () => {
    const { sut, mockItem } = makeSut();

    expect(sut(mockItem).loot.map((entry) => entry.itemKey)).toEqual([
      'falcon shield',
      'gold coin',
    ]);
  });

  describe('drop percent', () => {
    function lootOf(chance: number) {
      const { sut, mockItem } = makeSut();
      const loot = [{ itemKey: 'falcon shield', chance, maxAmount: null }];

      return sut({ ...mockItem, loot }).loot[0]!;
    }

    it('should read a guaranteed drop as 100 percent', () => {
      expect(lootOf(100_000).dropPercent).toBe(100);
    });

    it('should read a rare drop as a fraction of a percent', () => {
      expect(lootOf(250).dropPercent).toBe(0.25);
    });

    it('should leave the source chance and the max amount untouched', () => {
      const { sut, mockItem } = makeSut();

      expect(sut(mockItem).loot).toEqual([
        { itemKey: 'falcon shield', chance: 600, dropPercent: 0.6, maxAmount: null },
        { itemKey: 'gold coin', chance: 65_300, dropPercent: 65.3, maxAmount: 100 },
      ]);
    });
  });
});

describe('toBossLootItemResponse', () => {
  it('should carry a gear item’s stats, imbuements and flattened attributes', () => {
    const dto = toBossLootItemResponse(mockBossLootItem());

    expect(dto).toMatchObject({
      gameKey: 'falcon shield',
      slot: 'shield',
      tier: 'legendary',
      vocs: ['knight'],
      level: 100,
      def: 38,
      imbSlots: 2,
      imbCats: ['protection'],
    });
    expect(dto.attrs).toEqual([
      { key: 'absorb.physical', value: 5 },
      { key: 'skills.shielding', value: 3 },
    ]);
  });

  it('should carry the weapon type through as the classification it is', () => {
    // `wt` is `sword` / `axe` / `club` / `distance` / `wand` / `fist` — never a weight.
    const sword = mockBossLootItem({ gameKey: 'fire sword', wt: 'sword' });

    expect(toBossLootItemResponse(sword).wt).toBe('sword');
  });

  it('should say what the item is, which is not a column the DAO could have selected', () => {
    const rod = mockBossLootItem({
      gameKey: 'falcon rod',
      slot: EquipSlot.WEAPON,
      wt: 'wand',
      vocs: [Vocation.DRUID],
    });

    expect(toBossLootItemResponse(rod).itemTypes).toEqual([ItemType.ROD]);
    expect(toBossLootItemResponse(mockBossLootItem()).itemTypes).toEqual([ItemType.SHIELD]);
    expect(toBossLootItemResponse(mockBossLootCoin()).itemTypes).toEqual([ItemType.SELLABLE]);
  });

  it('should leave a coin’s absent stats null rather than defaulting them to zero', () => {
    const dto = toBossLootItemResponse(mockBossLootCoin());

    expect(dto).toMatchObject({ gameKey: 'gold coin', value: 1, slot: null, tier: null });
    expect([dto.vocs, dto.level, dto.atk, dto.def, dto.imbSlots, dto.imbCats]).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    expect(dto.attrs).toEqual([]);
  });

  it('should drop the surrogate row id the DAO grouped the attributes by', () => {
    const withRowId = mockBossLootItem({
      attrs: [{ itemId: 7, key: 'skills.melee', value: 3 }] as never,
    });

    expect(toBossLootItemResponse(withRowId).attrs).toEqual([{ key: 'skills.melee', value: 3 }]);
  });

  it('should import nothing from config/database/schemas (gotcha #3)', () => {
    const source = readFileSync(join(__dirname, 'boss-catalog.mapper.ts'), 'utf8');

    expect(source).not.toMatch(/config\/database\/schemas/);
  });
});

describe('toBossCatalogResponse', () => {
  it('should return every boss it was handed, including the ones that summon nothing', () => {
    const { mockItem } = makeSut();
    const alone = mockBossCatalogItem({ bossId: 2, gameKey: 'shadowpelt', summons: [] });

    const response = toBossCatalogResponse([mockItem, alone], []);

    expect(response.bosses.map((entry) => entry.gameKey)).toEqual([
      'grand_master_oberon',
      'shadowpelt',
    ]);
  });

  it('should carry the deduped item catalog through in the order the DAO returned it', () => {
    const { mockItem } = makeSut();

    const response = toBossCatalogResponse(
      [mockItem],
      [mockBossLootCoin(), mockBossLootItem({ gameKey: 'zaoan robe' })],
    );

    expect(response.items.map((entry) => entry.gameKey)).toEqual(['gold coin', 'zaoan robe']);
  });
});
