import type { BossElement, BossItemType, BossVocation } from '../types/boss.type';
import {
  BOSS_ELEMENTS,
  BOSS_ITEM_TYPES,
  BOSS_VOCATIONS,
  EMPTY_QUERY,
  type BossQuery,
} from './boss-filter.util';

/**
 * What `/bosses` carries in its URL. Filter state lived in component state until now, which meant a
 * refresh lost it and "the rods a druid can use at 200" was not a link.
 *
 * Every key is optional and a default is **omitted** rather than written down, exactly as
 * `captures-search.util.ts` does it: an unfiltered `/bosses` stays a bare URL, and junk is dropped
 * rather than rejected — a stale link filters on what it still can instead of failing to render.
 */
export type BossesSearch = {
  /** One-based, because it is user-facing. The grid works in zero-based indexes internally. */
  page?: number;
  pageSize?: number;
  search?: string;
  /** Serialised as a repeated `deals` param; absent means no element filter. */
  deals?: BossElement[];
  sortElements?: BossElement[];
  /** Only ever written alongside `sortElements`, which is the only thing it reverses. */
  isDescending?: boolean;
  minLevel?: number;
  maxLevel?: number;
  /** Serialised the same way the element lists are; an unknown vocation is dropped. */
  classes?: BossVocation[];
  itemTypes?: BossItemType[];
};

/** The page sizes the grid offers, smallest first — all multiples of its three columns. */
export const BOSS_PAGE_SIZES = [12, 24, 48] as const;

export const DEFAULT_BOSS_PAGE_SIZE = BOSS_PAGE_SIZES[0];

export const DEFAULT_BOSS_PAGE = 1;

function parsePage(value: unknown): number | undefined {
  const page = Number(value);

  return Number.isInteger(page) && page > DEFAULT_BOSS_PAGE ? page : undefined;
}

function parsePageSize(value: unknown): number | undefined {
  // An unknown size is not honoured: the pager offers a fixed set, and a URL asking for 500 would
  // render every card under a control claiming otherwise.
  if (!BOSS_PAGE_SIZES.some((size) => size === value || size === Number(value))) return undefined;

  return Number(value) === DEFAULT_BOSS_PAGE_SIZE ? undefined : Number(value);
}

/**
 * A level the game could state. Not clamped to the loaded bounds here — that is the drawer's job on
 * the way in (`normaliseLevelRange`), and a URL naming a level between two bosses is a legitimate
 * range that simply matches whoever falls inside it.
 */
function parseLevel(value: unknown): number | undefined {
  const level = Number(value);

  if (value === undefined || value === null || value === '') return undefined;

  return Number.isInteger(level) && level > 0 ? level : undefined;
}

function parseSearchText(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;

  return value;
}

/** A single value arrives as a string, several as an array; anything unknown is dropped. */
function parseMembers<T extends string>(value: unknown, known: readonly T[]): T[] | undefined {
  const raw = value === undefined ? [] : Array.isArray(value) ? value : [value];
  const members = raw.filter((member): member is T => known.some((one) => one === member));

  return members.length === 0 ? undefined : members;
}

function parseElements(value: unknown): BossElement[] | undefined {
  return parseMembers(value, BOSS_ELEMENTS);
}

/** Total tolerance for junk: an unparseable search renders the whole grid, unfiltered. */
export function parseBossesSearch(search: Record<string, unknown>): BossesSearch {
  const text = parseSearchText(search['search']);
  const deals = parseElements(search['deals']);
  const sortElements = parseElements(search['sortElements']);
  // `isDescending` reverses the resist order and means nothing without one, so it never survives
  // on its own — a URL carrying it alone would put a pressed button above an unsorted grid.
  const isDescending =
    sortElements !== undefined &&
    (search['isDescending'] === true || search['isDescending'] === 'true');

  const minLevel = parseLevel(search['minLevel']);
  const maxLevel = parseLevel(search['maxLevel']);
  const page = parsePage(search['page']);
  const pageSize = parsePageSize(search['pageSize']);
  const classes = parseMembers(search['classes'], BOSS_VOCATIONS);
  const itemTypes = parseMembers(search['itemTypes'], BOSS_ITEM_TYPES);

  return {
    ...(page === undefined ? {} : { page }),
    ...(pageSize === undefined ? {} : { pageSize }),
    ...(text === undefined ? {} : { search: text }),
    ...(deals === undefined ? {} : { deals }),
    ...(sortElements === undefined ? {} : { sortElements }),
    ...(isDescending ? { isDescending } : {}),
    ...(minLevel === undefined ? {} : { minLevel }),
    ...(maxLevel === undefined ? {} : { maxLevel }),
    ...(classes === undefined ? {} : { classes }),
    ...(itemTypes === undefined ? {} : { itemTypes }),
  };
}

/** The filter query the URL describes, in the shape `selectBosses` takes. */
export function bossesSearchQuery(search: BossesSearch): BossQuery {
  return {
    search: search.search ?? EMPTY_QUERY.search,
    deals: search.deals ?? EMPTY_QUERY.deals,
    sortElements: search.sortElements ?? EMPTY_QUERY.sortElements,
    isDescending: search.isDescending ?? EMPTY_QUERY.isDescending,
    minLevel: search.minLevel ?? EMPTY_QUERY.minLevel,
    maxLevel: search.maxLevel ?? EMPTY_QUERY.maxLevel,
    classes: search.classes ?? EMPTY_QUERY.classes,
    itemTypes: search.itemTypes ?? EMPTY_QUERY.itemTypes,
  };
}

/**
 * The search a filter change writes. Re-parsed, so every default drops back out of the URL.
 *
 * It returns to the first page, the same rule `withCaptureQuery` follows: the card on screen may
 * not survive the filter at all, so holding the index lands on a page that no longer exists.
 */
export function withBossQuery(search: BossesSearch, query: BossQuery): BossesSearch {
  return parseBossesSearch({
    ...search,
    page: DEFAULT_BOSS_PAGE,
    search: query.search,
    deals: query.deals,
    sortElements: query.sortElements,
    isDescending: query.isDescending,
    minLevel: query.minLevel,
    maxLevel: query.maxLevel,
    classes: query.classes,
    itemTypes: query.itemTypes,
  });
}

/** The search resolved to what the grid needs: defaults applied, page as a zero-based index. */
export function bossesSearchState(search: BossesSearch): { pageIndex: number; pageSize: number } {
  return {
    pageIndex: (search.page ?? DEFAULT_BOSS_PAGE) - 1,
    pageSize: search.pageSize ?? DEFAULT_BOSS_PAGE_SIZE,
  };
}

/**
 * One page of whatever `selectBosses` returned — its **output**, never its input. The resist sort
 * orders the whole filtered set, and slicing before it would only ever sort within one page.
 *
 * The index is clamped rather than corrected: a page past the end survives a filter narrowing the
 * grid, and a URL can carry one straight from a bookmark. Rendering the last page is the useful
 * answer, and the URL is left saying what it said.
 */
export function pageOfBosses<T>(
  selected: T[],
  state: { pageIndex: number; pageSize: number },
): { items: T[]; pageIndex: number; pageCount: number } {
  const pageCount = Math.max(1, Math.ceil(selected.length / state.pageSize));
  const pageIndex = Math.min(Math.max(state.pageIndex, 0), pageCount - 1);

  return {
    items: selected.slice(pageIndex * state.pageSize, (pageIndex + 1) * state.pageSize),
    pageIndex,
    pageCount,
  };
}

/**
 * The search a page change writes. A default drops out of the URL rather than being written as
 * `?page=1`, so paging forward and back leaves the address bar as it started.
 */
export function withBossPage(search: BossesSearch, page: number): BossesSearch {
  return parseBossesSearch({ ...search, page });
}

/** A size change returns to the first page: the cards on screen are not on the same page any more. */
export function withBossPageSize(search: BossesSearch, pageSize: number): BossesSearch {
  return parseBossesSearch({ ...search, page: DEFAULT_BOSS_PAGE, pageSize });
}
