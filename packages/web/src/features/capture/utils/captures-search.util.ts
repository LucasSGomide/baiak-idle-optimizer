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

/** Total tolerance for junk: any unparseable search lands on the first page at the default size. */
export function parseCapturesSearch(search: Record<string, unknown>): CapturesSearch {
  const page = parsePage(search['page']);
  const pageSize = parsePageSize(search['pageSize']);

  return {
    ...(page === undefined ? {} : { page }),
    ...(pageSize === undefined ? {} : { pageSize }),
  };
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
