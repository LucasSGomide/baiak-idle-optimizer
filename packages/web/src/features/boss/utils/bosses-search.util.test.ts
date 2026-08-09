import { describe, expect, it } from 'vitest';

import { aBoss } from '../mocks/boss.mock';
import { EMPTY_QUERY, selectBosses } from './boss-filter.util';
import {
  bossesSearchQuery,
  bossesSearchState,
  pageOfBosses,
  parseBossesSearch,
  withBossPage,
  withBossPageSize,
  withBossQuery,
} from './bosses-search.util';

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

describe('parseBossesSearch — paging', () => {
  it('keeps a page and a size the pager actually offers', () => {
    expect(parseBossesSearch({ page: '3', pageSize: '24' })).toEqual({ page: 3, pageSize: 24 });
  });

  it('falls back to the default size for one the grid does not offer', () => {
    expect(parseBossesSearch({ pageSize: '500' })).toEqual({});
    expect(parseBossesSearch({ pageSize: 'nonsense' })).toEqual({});
  });

  it('omits both defaults, so paging forward and back leaves a bare URL', () => {
    expect(parseBossesSearch({ page: '1', pageSize: '12' })).toEqual({});
  });
});

describe('bossesSearchState', () => {
  it('applies the defaults and hands the grid a zero-based index', () => {
    expect(bossesSearchState({})).toEqual({ pageIndex: 0, pageSize: 12 });
    expect(bossesSearchState({ page: 4, pageSize: 48 })).toEqual({ pageIndex: 3, pageSize: 48 });
  });
});

describe('withBossPage, withBossPageSize and the return to page 1', () => {
  it('writes a page while leaving the size alone, and drops page 1 out of the URL', () => {
    expect(withBossPage({ pageSize: 24 }, 3)).toEqual({ page: 3, pageSize: 24 });
    expect(withBossPage({ page: 5 }, 1)).toEqual({});
  });

  it('returns to the first page on a size change — the cards have moved', () => {
    expect(withBossPageSize({ page: 7 }, 24)).toEqual({ pageSize: 24 });
  });

  it('returns to the first page on any filter change', () => {
    expect(withBossQuery({ page: 7, pageSize: 24 }, { ...EMPTY_QUERY, search: 'rod' })).toEqual({
      pageSize: 24,
      search: 'rod',
    });
  });
});

describe('pageOfBosses', () => {
  /** Thirteen bosses, level order — one more than a page holds. */
  const bosses = Array.from({ length: 13 }, (_, index) =>
    aBoss({ bossId: index + 1, minLevel: (index + 1) * 10 }),
  );

  it('cuts the page out of what selectBosses already ordered, not out of the catalog', () => {
    // The softest to fire is the last boss in level order; the sort has to reach page 1 for it.
    const ordered = selectBosses(
      bosses.map((boss, index) =>
        index === bosses.length - 1
          ? { ...boss, resists: [{ element: 'fire' as const, value: -50 }] }
          : boss,
      ),
      { ...EMPTY_QUERY, sortElements: ['fire'] },
    );

    const page = pageOfBosses(ordered, { pageIndex: 0, pageSize: 12 });

    expect(page.items).toHaveLength(12);
    expect(page.items[0]?.boss.minLevel).toBe(130);
    expect(page.pageCount).toBe(2);
  });

  it('renders the last page rather than an empty one for an index past the end', () => {
    const selected = selectBosses(bosses, EMPTY_QUERY);

    const page = pageOfBosses(selected, { pageIndex: 9, pageSize: 12 });

    expect(page.pageIndex).toBe(1);
    expect(page.items).toHaveLength(1);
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
