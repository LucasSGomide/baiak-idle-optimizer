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
  const classes = parseMembers(search['classes'], BOSS_VOCATIONS);
  const itemTypes = parseMembers(search['itemTypes'], BOSS_ITEM_TYPES);

  return {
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

/** The search a filter change writes. Re-parsed, so every default drops back out of the URL. */
export function withBossQuery(search: BossesSearch, query: BossQuery): BossesSearch {
  return parseBossesSearch({
    ...search,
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
