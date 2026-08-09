import type { Boss, BossElement } from '../types/boss.type';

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
}

export const EMPTY_QUERY: BossQuery = {
  search: '',
  deals: [],
  sortElements: [],
  isDescending: false,
};

/**
 * The search runs over the **full** loot list the endpoint returned, not the 3–4 drops the card
 * shows — "gold token" has to find the boss that drops it even when the card does not display it.
 */
function matchesSearch(boss: Boss, search: string): boolean {
  const needle = search.trim().toLowerCase();

  if (needle === '') return true;
  if (boss.name.toLowerCase().includes(needle)) return true;

  return boss.loot.some((entry) => entry.itemKey.toLowerCase().includes(needle));
}

function matchesDeals(boss: Boss, deals: BossElement[]): boolean {
  return deals.length === 0 || deals.some((element) => boss.deals.includes(element));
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
export function selectBosses(bosses: Boss[], query: BossQuery): Boss[] {
  const matched = bosses.filter(
    (boss) => matchesSearch(boss, query.search) && matchesDeals(boss, query.deals),
  );

  const sortElements = query.sortElements;

  if (sortElements.length === 0) return matched;

  const direction = query.isDescending ? -1 : 1;

  // Least resistant first: a −25 sorts above a 0, and a boss resisting every picked element sorts
  // last rather than being dropped. Level is the tiebreak, always ascending — reversing it would
  // put the highest-level of an equally-soft group first, which is never what was asked for.
  return [...matched].sort(
    (left, right) =>
      direction * (softestAgainst(left, sortElements) - softestAgainst(right, sortElements)) ||
      left.minLevel - right.minLevel,
  );
}
