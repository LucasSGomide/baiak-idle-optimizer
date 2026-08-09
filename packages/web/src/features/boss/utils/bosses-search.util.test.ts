import { describe, expect, it } from 'vitest';

import { EMPTY_QUERY } from './boss-filter.util';
import { bossesSearchQuery, parseBossesSearch, withBossQuery } from './bosses-search.util';

describe('parseBossesSearch', () => {
  it('keeps the search text, the elements and the reversed order', () => {
    expect(
      parseBossesSearch({
        search: 'rod',
        deals: ['fire', 'death'],
        sortElements: 'ice',
        isDescending: 'true',
      }),
    ).toEqual({
      search: 'rod',
      deals: ['fire', 'death'],
      sortElements: ['ice'],
      isDescending: true,
    });
  });

  it('drops an element name the game does not have rather than failing the whole search', () => {
    expect(parseBossesSearch({ deals: ['fire', 'plasma'], sortElements: ['nonsense'] })).toEqual({
      deals: ['fire'],
    });
  });

  it('omits an empty group entirely, so a bare /bosses stays a bare URL', () => {
    expect(parseBossesSearch({})).toEqual({});
    expect(parseBossesSearch({ search: '   ', deals: [], isDescending: 'false' })).toEqual({});
  });

  it('refuses a reversed order with nothing to reverse', () => {
    expect(parseBossesSearch({ isDescending: 'true' })).toEqual({});
  });
});

describe('bossesSearchQuery', () => {
  it('fills every default an absent key stands for', () => {
    expect(bossesSearchQuery({})).toEqual(EMPTY_QUERY);
  });

  it('reads back what the URL states', () => {
    expect(
      bossesSearchQuery({ search: 'rod', sortElements: ['fire'], isDescending: true }),
    ).toEqual({
      search: 'rod',
      deals: [],
      sortElements: ['fire'],
      isDescending: true,
      minLevel: null,
      maxLevel: null,
      classes: [],
      itemTypes: [],
    });
  });
});

describe('withBossQuery', () => {
  it('writes what the controls hold and omits every default', () => {
    expect(withBossQuery({ search: 'ober' }, EMPTY_QUERY)).toEqual({});
    expect(withBossQuery({}, { ...EMPTY_QUERY, search: 'rod', sortElements: ['fire'] })).toEqual({
      search: 'rod',
      sortElements: ['fire'],
    });
  });
});
