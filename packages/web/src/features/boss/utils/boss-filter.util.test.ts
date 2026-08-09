import { describe, expect, it } from 'vitest';

import { aBoss, aLonelyBoss, aLootCoin, aLootItem } from '../mocks/boss.mock';
import {
  bossLevelBounds,
  EMPTY_QUERY,
  normaliseLevelRange,
  selectBosses,
  selectedFilterCount,
  type SelectedBoss,
} from './boss-filter.util';

function makeSut() {
  // Oberon resists ice, is neutral to fire; Shadowpelt is soft to fire and neutral to ice.
  const oberon = aBoss({
    resists: [
      { element: 'physical', value: 0 },
      { element: 'energy', value: 0 },
      { element: 'earth', value: 0 },
      { element: 'fire', value: 0 },
      { element: 'ice', value: 30 },
      { element: 'holy', value: 0 },
      { element: 'death', value: 0 },
    ],
  });
  const shadowpelt = aLonelyBoss({
    resists: [
      { element: 'physical', value: 0 },
      { element: 'energy', value: 0 },
      { element: 'earth', value: 0 },
      { element: 'fire', value: -25 },
      { element: 'ice', value: 0 },
      { element: 'holy', value: 0 },
      { element: 'death', value: 0 },
    ],
  });

  return { sut: selectBosses, bosses: [shadowpelt, oberon] };
}

const names = (selected: SelectedBoss[]) => selected.map((entry) => entry.boss.name);

describe('selectBosses', () => {
  it('returns the catalog untouched with an empty query', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, EMPTY_QUERY))).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('matches a partial boss name case-insensitively', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, search: 'OBER' }))).toEqual(['Grand Master Oberon']);
  });

  it('matches an item deep in the loot list, past the drops a card shows', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, search: 'gold coin' }))).toEqual([
      'Grand Master Oberon',
    ]);
  });

  it('narrows to bosses dealing an element, and to either of two', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, deals: ['death'] }))).toEqual(['Shadowpelt']);
    expect(names(sut(bosses, { ...EMPTY_QUERY, deals: ['death', 'holy'] }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
  });

  it('orders by resistance least resistant first, keeping every boss', () => {
    const { sut, bosses } = makeSut();

    const byFire = sut(bosses, { ...EMPTY_QUERY, sortElements: ['fire'] });

    expect(names(byFire)).toEqual(['Shadowpelt', 'Grand Master Oberon']);
    expect(byFire).toHaveLength(2);
  });

  it('keeps a boss that resists the sorted element, ordered after the soft ones', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['ice'] }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
  });

  it('reverses the order on the direction toggle', () => {
    const { sut, bosses } = makeSut();

    expect(
      names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['fire'], isDescending: true })),
    ).toEqual(['Grand Master Oberon', 'Shadowpelt']);
  });

  it('breaks a resist tie by level ascending, whichever direction is picked', () => {
    const { sut, bosses } = makeSut();

    expect(names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['holy'] }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
    expect(
      names(sut(bosses, { ...EMPTY_QUERY, sortElements: ['holy'], isDescending: true })),
    ).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('ranks a boss by its lowest resist among several picked elements, not by their total', () => {
    // Oberon is mildly soft to both; Shadowpelt is very soft to fire and resists ice hard. A sum
    // would put Oberon first (−20 against +10); the lowest-resist rule puts Shadowpelt first,
    // because −30 is the hit an attacker holding both elements would actually land.
    const oberon = aBoss({
      resists: [
        { element: 'fire', value: -10 },
        { element: 'ice', value: -10 },
      ],
    });
    const shadowpelt = aLonelyBoss({
      resists: [
        { element: 'fire', value: -30 },
        { element: 'ice', value: 40 },
      ],
    });

    const ordered = selectBosses([oberon, shadowpelt], {
      ...EMPTY_QUERY,
      sortElements: ['fire', 'ice'],
    });

    expect(names(ordered)).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('returns nothing for a search that matches nothing, rather than everything', () => {
    const { sut, bosses } = makeSut();

    expect(sut(bosses, { ...EMPTY_QUERY, search: 'no such boss' })).toEqual([]);
  });

  it('keeps the levels inside the range, inclusive at both ends', () => {
    const { sut, bosses } = makeSut();

    // Shadowpelt unlocks at 5, Oberon at 100.
    expect(names(sut(bosses, { ...EMPTY_QUERY, minLevel: 5, maxLevel: 100 }))).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
    expect(names(sut(bosses, { ...EMPTY_QUERY, minLevel: 6 }))).toEqual(['Grand Master Oberon']);
    expect(names(sut(bosses, { ...EMPTY_QUERY, maxLevel: 99 }))).toEqual(['Shadowpelt']);
  });
});

describe('selectBosses — the drops themselves', () => {
  /**
   * One boss dropping four things: a knight's shield, a druid rod, a robe no vocation is stated
   * for, and a coin. The catalog they resolve against is what the API classified them as.
   */
  function makeDropSut() {
    const boss = aBoss({
      loot: [
        { itemKey: 'falcon shield', chance: 600, dropPercent: 0.6, maxAmount: null },
        { itemKey: 'falcon rod', chance: 700, dropPercent: 0.7, maxAmount: null },
        { itemKey: 'zaoan robe', chance: 800, dropPercent: 0.8, maxAmount: null },
        { itemKey: 'gold coin', chance: 65_300, dropPercent: 65.3, maxAmount: 100 },
      ],
    });
    const itemsByKey = new Map(
      [
        aLootItem(),
        aLootItem({
          gameKey: 'falcon rod',
          slot: 'weapon',
          itemTypes: ['rod'],
          vocs: ['druid'],
          wt: 'wand',
        }),
        // Null `vocs` on equipment is "any vocation can use it", which is not the same as classless.
        aLootItem({ gameKey: 'zaoan robe', slot: 'armor', itemTypes: ['armor'], vocs: null }),
        aLootCoin(),
      ].map((item) => [item.gameKey, item]),
    );

    return { sut: selectBosses, bosses: [boss], itemsByKey };
  }

  const dropKeys = (selected: SelectedBoss[]) =>
    selected.flatMap((entry) => entry.drops.map((drop) => drop.itemKey));

  it('keeps only the drops matching both groups, and filters nothing on an empty one', () => {
    const { sut, bosses, itemsByKey } = makeDropSut();

    expect(dropKeys(sut(bosses, EMPTY_QUERY, itemsByKey))).toHaveLength(4);
    expect(dropKeys(sut(bosses, { ...EMPTY_QUERY, itemTypes: ['rod'] }, itemsByKey))).toEqual([
      'falcon rod',
    ]);
    // A druid's gear *and* a rod: the shield is a knight's, the robe is not a rod.
    expect(
      dropKeys(sut(bosses, { ...EMPTY_QUERY, classes: ['druid'], itemTypes: ['rod'] }, itemsByKey)),
    ).toEqual(['falcon rod']);
  });

  it('reads null vocs as every class, and a sellable as no class at all', () => {
    const { sut, bosses, itemsByKey } = makeDropSut();

    // The robe states no vocation, so it survives every class filter; the coin survives none.
    expect(dropKeys(sut(bosses, { ...EMPTY_QUERY, classes: ['knight'] }, itemsByKey))).toEqual([
      'falcon shield',
      'zaoan robe',
    ]);
    expect(dropKeys(sut(bosses, { ...EMPTY_QUERY, classes: ['monk'] }, itemsByKey))).toEqual([
      'zaoan robe',
    ]);
  });

  it('drops a boss whose every drop was filtered out', () => {
    const { sut, bosses, itemsByKey } = makeDropSut();

    expect(sut(bosses, { ...EMPTY_QUERY, itemTypes: ['axe'] }, itemsByKey)).toEqual([]);
  });

  it('reports the list a narrowed set came from, so the card can say `4 of 65`', () => {
    const { sut, bosses, itemsByKey } = makeDropSut();

    const [narrowed] = sut(bosses, { ...EMPTY_QUERY, itemTypes: ['rod'] }, itemsByKey);

    expect(narrowed?.totalDrops).toBe(4);
    expect(narrowed?.drops).toHaveLength(1);
  });

  it('searches the surviving drops only, not the ones the filter already discarded', () => {
    const { sut, bosses, itemsByKey } = makeDropSut();

    // `gold coin` is on the boss's table, but a class filter has already ruled it out.
    expect(sut(bosses, { ...EMPTY_QUERY, search: 'gold coin' }, itemsByKey)).toHaveLength(1);
    expect(
      sut(bosses, { ...EMPTY_QUERY, search: 'gold coin', classes: ['druid'] }, itemsByKey),
    ).toEqual([]);
  });
});

describe('bossLevelBounds', () => {
  it('spans the levels the loaded bosses actually unlock at', () => {
    const { bosses } = makeSut();

    expect(bossLevelBounds(bosses)).toEqual({ min: 5, max: 100 });
  });

  it('has no bounds to state with nothing loaded', () => {
    expect(bossLevelBounds([])).toBeNull();
  });
});

describe('normaliseLevelRange', () => {
  const bounds = { min: 5, max: 340 };

  it('swaps a range typed the wrong way round rather than emptying the grid', () => {
    expect(normaliseLevelRange({ minLevel: 300, maxLevel: 200 }, bounds)).toEqual({
      minLevel: 200,
      maxLevel: 300,
    });
  });

  it('clamps a level no boss reaches back into the loaded bounds', () => {
    expect(normaliseLevelRange({ minLevel: 1, maxLevel: 9_000 }, bounds)).toEqual({
      minLevel: 5,
      maxLevel: 340,
    });
  });

  it('leaves an empty side unbounded', () => {
    expect(normaliseLevelRange({ minLevel: null, maxLevel: 200 }, bounds)).toEqual({
      minLevel: null,
      maxLevel: 200,
    });
    expect(normaliseLevelRange({ minLevel: null, maxLevel: null }, bounds)).toEqual({
      minLevel: null,
      maxLevel: null,
    });
  });

  it('clamps nothing when nothing is loaded to clamp against', () => {
    expect(normaliseLevelRange({ minLevel: 1, maxLevel: 9_000 }, null)).toEqual({
      minLevel: 1,
      maxLevel: 9_000,
    });
  });
});

describe('selectedFilterCount', () => {
  it('counts each value picked, not each group holding one', () => {
    expect(selectedFilterCount(EMPTY_QUERY)).toBe(0);
    expect(selectedFilterCount({ ...EMPTY_QUERY, minLevel: 200 })).toBe(1);
    expect(selectedFilterCount({ ...EMPTY_QUERY, minLevel: 200, maxLevel: 300 })).toBe(2);
  });

  it('ignores the controls that stayed outside the drawer', () => {
    expect(
      selectedFilterCount({
        ...EMPTY_QUERY,
        search: 'rod',
        deals: ['fire'],
        sortElements: ['ice'],
      }),
    ).toBe(0);
  });
});
