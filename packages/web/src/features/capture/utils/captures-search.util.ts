import type { CaptureKind } from '../types/capture.type';
import type { CaptureQuery } from './capture-filter.util';

/** Every kind the recorder produces. A URL naming anything else is filtering on nothing. */
const CAPTURE_KINDS: CaptureKind[] = ['hunt', 'boss_run'];

/** The page sizes the captures table offers, smallest first. The first entry is the default. */
export const CAPTURE_PAGE_SIZES = [10, 25, 50] as const;

export const DEFAULT_CAPTURE_PAGE_SIZE = CAPTURE_PAGE_SIZES[0];

export const DEFAULT_CAPTURE_PAGE = 1;

/**
 * What `/captures` carries in its URL. Paging lives here rather than in page state so returning
 * from a capture's report lands on the page the user left.
 *
 * Both keys are optional, and a default is **omitted** rather than written down: `/captures` stays
 * a clean URL, and every `Link` to the screen keeps working without spelling out a page it does not
 * care about. `capturesSearchState` is what turns the absent keys back into concrete values.
 */
export type CapturesSearch = {
  /** One-based, because it is user-facing. The table works in zero-based indexes internally. */
  page?: number;
  pageSize?: number;
  search?: string;
  /** Serialised as a repeated `kinds` param; absent means no kind filter. */
  kinds?: CaptureKind[];
};

function parsePage(value: unknown): number | undefined {
  const page = Number(value);

  return Number.isInteger(page) && page > DEFAULT_CAPTURE_PAGE ? page : undefined;
}

function parsePageSize(value: unknown): number | undefined {
  const pageSize = Number(value);

  // An unknown size is not honoured: the pager offers a fixed set, and a URL asking for 10,000
  // rows would render the whole table under a control claiming otherwise.
  if (!CAPTURE_PAGE_SIZES.some((size) => size === pageSize)) return undefined;

  return pageSize === DEFAULT_CAPTURE_PAGE_SIZE ? undefined : pageSize;
}

function parseSearchText(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;

  return value;
}

/** A single value arrives as a string, several as an array; anything unknown is dropped. */
function parseKinds(value: unknown): CaptureKind[] | undefined {
  const raw = value === undefined ? [] : Array.isArray(value) ? value : [value];
  const kinds = raw.filter((kind): kind is CaptureKind =>
    CAPTURE_KINDS.some((known) => known === kind),
  );

  return kinds.length === 0 ? undefined : kinds;
}

/** Total tolerance for junk: any unparseable search lands on the first page, unfiltered. */
export function parseCapturesSearch(search: Record<string, unknown>): CapturesSearch {
  const page = parsePage(search['page']);
  const pageSize = parsePageSize(search['pageSize']);
  const text = parseSearchText(search['search']);
  const kinds = parseKinds(search['kinds']);

  return {
    ...(page === undefined ? {} : { page }),
    ...(pageSize === undefined ? {} : { pageSize }),
    ...(text === undefined ? {} : { search: text }),
    ...(kinds === undefined ? {} : { kinds }),
  };
}

/** The filter query the URL describes, in the shape `selectCaptures` takes. */
export function capturesSearchQuery(search: CapturesSearch): CaptureQuery {
  return { search: search.search ?? '', kinds: search.kinds ?? [] };
}

/**
 * A filter change returns to the first page: the row that was on screen may not survive the
 * filter at all, so holding the index would land on a page that no longer exists.
 */
export function withCaptureQuery(search: CapturesSearch, query: CaptureQuery): CapturesSearch {
  return parseCapturesSearch({
    ...search,
    page: DEFAULT_CAPTURE_PAGE,
    search: query.search,
    kinds: query.kinds,
  });
}

/** The search resolved to what the table needs: defaults applied, page as a zero-based index. */
export function capturesSearchState(search: CapturesSearch): {
  pageIndex: number;
  pageSize: number;
} {
  return {
    pageIndex: (search.page ?? DEFAULT_CAPTURE_PAGE) - 1,
    pageSize: search.pageSize ?? DEFAULT_CAPTURE_PAGE_SIZE,
  };
}

/**
 * The search a page change writes. A default drops out of the URL rather than being written as
 * `?page=1`, so paging forward and back leaves the address bar as it started.
 */
export function withCapturePage(search: CapturesSearch, page: number): CapturesSearch {
  return parseCapturesSearch({ ...search, page });
}

/** A size change returns to the first page: the rows on screen are not on the same page any more. */
export function withCapturePageSize(search: CapturesSearch, pageSize: number): CapturesSearch {
  return parseCapturesSearch({ ...search, page: DEFAULT_CAPTURE_PAGE, pageSize });
}
