import { describe, expect, it } from 'vitest';

import {
  capturesSearchState,
  parseCapturesSearch,
  withCapturePage,
  withCapturePageSize,
} from './captures-search.util';

describe('parseCapturesSearch', () => {
  it('keeps a page and a size the pager actually offers', () => {
    expect(parseCapturesSearch({ page: '3', pageSize: '25' })).toEqual({ page: 3, pageSize: 25 });
  });

  it('omits the defaults so a clean /captures keeps a clean URL', () => {
    expect(parseCapturesSearch({ page: '1', pageSize: '10' })).toEqual({});
    expect(parseCapturesSearch({})).toEqual({});
  });

  it.each([['0'], ['-2'], ['1.5'], ['nonsense'], [null]])(
    'falls back to the first page for %s',
    (page) => {
      expect(parseCapturesSearch({ page })).toEqual({});
    },
  );

  it('refuses a page size the pager does not offer', () => {
    // A URL asking for 10,000 rows would render the whole table under a control claiming otherwise.
    expect(parseCapturesSearch({ pageSize: '10000' })).toEqual({});
  });
});

describe('capturesSearchState', () => {
  it('applies the defaults and hands the table a zero-based index', () => {
    expect(capturesSearchState({})).toEqual({ pageIndex: 0, pageSize: 10 });
    expect(capturesSearchState({ page: 4, pageSize: 50 })).toEqual({ pageIndex: 3, pageSize: 50 });
  });
});

describe('withCapturePage', () => {
  it('writes the page while leaving the size alone', () => {
    expect(withCapturePage({ pageSize: 25 }, 3)).toEqual({ page: 3, pageSize: 25 });
  });

  it('drops the first page out of the URL rather than writing page=1', () => {
    expect(withCapturePage({ page: 5 }, 1)).toEqual({});
  });
});

describe('withCapturePageSize', () => {
  it('returns to the first page, because the rows on screen have moved', () => {
    expect(withCapturePageSize({ page: 7 }, 25)).toEqual({ pageSize: 25 });
  });
});
