import { mockBossCatalogItem } from '../../../application/dao/boss-catalog.dao.mock';
import { Element } from '../../../domain/value-object/element.enum';
import { toBossCatalogResponse, toBossResponse } from './boss-catalog.mapper';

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

describe('toBossCatalogResponse', () => {
  it('should return every boss it was handed, including the ones that summon nothing', () => {
    const { mockItem } = makeSut();
    const alone = mockBossCatalogItem({ bossId: 2, gameKey: 'shadowpelt', summons: [] });

    const response = toBossCatalogResponse([mockItem, alone]);

    expect(response.bosses.map((entry) => entry.gameKey)).toEqual([
      'grand_master_oberon',
      'shadowpelt',
    ]);
  });
});
