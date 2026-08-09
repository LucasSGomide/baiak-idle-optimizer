import type {
  Boss,
  BossElement,
  BossItemType,
  BossLoot,
  BossLootItem,
  BossVocation,
} from '../types/boss.type';

/**
 * Substring matching, set membership and ordering over the 96 bosses already in memory. None of it
 * is rule-shaped calculation — nothing here scores a boss or derives a number (non-negotiable 9);
 * the moment something does, it belongs in the API.
 */

/**
 * The seven elements, listed rather than derived from the loaded bosses: the filter offers every
 * element the game has, and an element no boss on screen happens to deal is a legitimate search
 * that returns nothing. The URL parser drops anything outside this list.
 */
export const BOSS_ELEMENTS: BossElement[] = [
  'physical',
  'energy',
  'earth',
  'fire',
  'ice',
  'holy',
  'death',
];

/** The five vocations, listed for the same reason the elements are: the filter offers all of them. */
export const BOSS_VOCATIONS: BossVocation[] = ['knight', 'paladin', 'sorcerer', 'druid', 'monk'];

/**
 * Every type the API can classify an item as, in the order the drawer offers them: the six weapon
 * skills, the eight slots, then everything that is not equipment. Mirrors the generated `ItemType`
 * — the typecheck is what keeps it from drifting, since a missing member would not compile.
 */
export const BOSS_ITEM_TYPES: BossItemType[] = [
  'sword',
  'axe',
  'club',
  'distance',
  'fist',
  'wand',
  'rod',
  'shield',
  'helmet',
  'armor',
  'legs',
  'boots',
  'amulet',
  'ring',
  'ammo',
  'sellable',
];

export interface BossQuery {
  /** Matched case-insensitively against the boss name and every item key in its full loot list. */
  search: string;
  /** A boss matches if it deals **any** of these. Empty means no `deals` filter at all. */
  deals: BossElement[];
  /**
   * Order by resistance against these elements, least resistant first. Empty keeps level order.
   *
   * Several elements means "whichever of these I can deal" — a boss is ranked by its *lowest*
   * resistance among them, not by their total. A sum would be a score, and a score is rule-shaped
   * calculation that belongs to the API (non-negotiable 9).
   */
  sortElements: BossElement[];
  /** Reverses the resist order to most-resistant first. Ignored with no `sortElements`. */
  isDescending: boolean;
  /** Lowest `boss.minLevel` to keep, inclusive. Null is unbounded below. */
  minLevel: number | null;
  /** Highest `boss.minLevel` to keep, inclusive. Null is unbounded above. */
  maxLevel: number | null;
  /**
   * Keep only the drops **this vocation can use**. Empty means no class filter.
   *
   * Set membership over `vocs`, which the API already states — nothing here decides who may hold
   * what. A `vocs` of null is "any vocation", but only on equipment: a crystal coin has no class,
   * so nothing classed `sellable` ever matches a class filter.
   */
  classes: BossVocation[];
  /** Keep only the drops that are one of these, per the API's own `itemTypes`. Empty filters not. */
  itemTypes: BossItemType[];
}

/**
 * A boss and the drops that survived the filter, with the size of the list they came from — which
 * is what lets a narrowed card head its list `Drops (4 of 65)` rather than claiming the boss only
 * ever drops four things.
 */
export interface SelectedBoss {
  boss: Boss;
  drops: BossLoot[];
  totalDrops: number;
}

export const EMPTY_QUERY: BossQuery = {
  search: '',
  deals: [],
  sortElements: [],
  isDescending: false,
  minLevel: null,
  maxLevel: null,
  classes: [],
  itemTypes: [],
};

export type LevelBounds = { min: number; max: number };

/**
 * The level range the loaded bosses actually span — 5 to 340 today. Shown as the range input's
 * placeholders and used to clamp what is typed, so the filter cannot be pointed somewhere no boss
 * is. Null when nothing is loaded, which is the same case the grid renders its empty state for.
 */
export function bossLevelBounds(bosses: Boss[]): LevelBounds | null {
  if (bosses.length === 0) return null;

  const levels = bosses.map((boss) => boss.minLevel);

  return { min: Math.min(...levels), max: Math.max(...levels) };
}

/**
 * The range as the grid should read it: each side clamped into the loaded bounds, and a pair the
 * wrong way round swapped rather than refused. Typing 300 into the low box before touching the high
 * one is a normal way to reach "300 and up", and an empty grid is a worse answer than the obvious
 * one. Either side null is unbounded and stays that way.
 */
export function normaliseLevelRange(
  range: { minLevel: number | null; maxLevel: number | null },
  bounds: LevelBounds | null,
): { minLevel: number | null; maxLevel: number | null } {
  const clamp = (level: number | null): number | null =>
    level === null || bounds === null ? level : Math.min(Math.max(level, bounds.min), bounds.max);

  const minLevel = clamp(range.minLevel);
  const maxLevel = clamp(range.maxLevel);

  if (minLevel !== null && maxLevel !== null && minLevel > maxLevel) {
    return { minLevel: maxLevel, maxLevel: minLevel };
  }

  return { minLevel, maxLevel };
}

/**
 * What the drawer's trigger badge counts: every **value** picked across its groups, not every group
 * that has one. A badge stuck at the group count reads the same for one class picked and three.
 */
export function selectedFilterCount(query: BossQuery): number {
  return (
    query.classes.length +
    query.itemTypes.length +
    (query.minLevel === null ? 0 : 1) +
    (query.maxLevel === null ? 0 : 1)
  );
}

/** Whether anything narrows the drops themselves, as opposed to which bosses are listed. */
function isDropFiltered(query: BossQuery): boolean {
  return query.classes.length > 0 || query.itemTypes.length > 0;
}

/**
 * A class filter only ever matches equipment. Null `vocs` is "any vocation" — but only on something
 * a vocation could hold; a crystal coin says nothing about class because there is nothing to say.
 */
function matchesClasses(item: BossLootItem, classes: BossVocation[]): boolean {
  if (classes.length === 0) return true;
  if (item.itemTypes.includes('sellable')) return false;
  if (item.vocs === null) return true;

  return item.vocs.some((vocation) => classes.includes(vocation));
}

function matchesItemTypes(item: BossLootItem, itemTypes: BossItemType[]): boolean {
  return itemTypes.length === 0 || item.itemTypes.some((type) => itemTypes.includes(type));
}

/**
 * The drops that survive the class and type selection — **both** have to match, and an empty group
 * narrows nothing. A row whose key the catalog does not carry cannot be classified, so it survives
 * only while nothing is filtering on what it is.
 */
function selectDrops(
  boss: Boss,
  query: BossQuery,
  itemsByKey: ReadonlyMap<string, BossLootItem>,
): BossLoot[] {
  if (!isDropFiltered(query)) return boss.loot;

  return boss.loot.filter((entry) => {
    const item = itemsByKey.get(entry.itemKey);

    if (item === undefined) return false;

    return matchesClasses(item, query.classes) && matchesItemTypes(item, query.itemTypes);
  });
}

/**
 * The search runs over the drops that **survived** — "gold token" finds the boss that drops it even
 * when the card is too short to show it, but not once a class filter has ruled that token out.
 * Searching what the filter already discarded would put a card on screen with nothing in it.
 */
function matchesSearch(boss: Boss, drops: BossLoot[], search: string): boolean {
  const needle = search.trim().toLowerCase();

  if (needle === '') return true;
  if (boss.name.toLowerCase().includes(needle)) return true;

  return drops.some((entry) => entry.itemKey.toLowerCase().includes(needle));
}

function matchesDeals(boss: Boss, deals: BossElement[]): boolean {
  return deals.length === 0 || deals.some((element) => boss.deals.includes(element));
}

/** Inclusive at both ends, against the level the boss unlocks at. An empty side is unbounded. */
function matchesLevel(boss: Boss, query: BossQuery): boolean {
  return (
    (query.minLevel === null || boss.minLevel >= query.minLevel) &&
    (query.maxLevel === null || boss.minLevel <= query.maxLevel)
  );
}

function resistAgainst(boss: Boss, element: BossElement): number {
  return boss.resists.find((resist) => resist.element === element)?.value ?? 0;
}

/**
 * The softest the boss is to anything in `elements` — the resistance the attacker would pick if
 * they could deal any of them. A min, never a sum: totalling several elements would rank a boss by
 * damage it is not going to take.
 */
function softestAgainst(boss: Boss, elements: BossElement[]): number {
  return Math.min(...elements.map((element) => resistAgainst(boss, element)));
}

/**
 * Filtered and ordered. With no `sortElements` the API's own `min_level asc, name asc` is preserved
 * — the list arrives in that order, and a stable sort on an empty key would only risk disturbing it.
 */
export function selectBosses(
  bosses: Boss[],
  query: BossQuery,
  itemsByKey: ReadonlyMap<string, BossLootItem> = new Map(),
): SelectedBoss[] {
  // Drops first: a boss survives on what is left of its loot, and the search runs over that.
  const matched = bosses
    .map((boss) => ({
      boss,
      drops: selectDrops(boss, query, itemsByKey),
      totalDrops: boss.loot.length,
    }))
    .filter(
      (entry) =>
        (!isDropFiltered(query) || entry.drops.length > 0) &&
        matchesSearch(entry.boss, entry.drops, query.search) &&
        matchesDeals(entry.boss, query.deals) &&
        matchesLevel(entry.boss, query),
    );

  const sortElements = query.sortElements;

  if (sortElements.length === 0) return matched;

  const direction = query.isDescending ? -1 : 1;

  // Least resistant first: a −25 sorts above a 0, and a boss resisting every picked element sorts
  // last rather than being dropped. Level is the tiebreak, always ascending — reversing it would
  // put the highest-level of an equally-soft group first, which is never what was asked for.
  return [...matched].sort(
    (left, right) =>
      direction *
        (softestAgainst(left.boss, sortElements) - softestAgainst(right.boss, sortElements)) ||
      left.boss.minLevel - right.boss.minLevel,
  );
}
