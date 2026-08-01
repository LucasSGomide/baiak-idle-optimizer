import type { Boss, BossElement } from '../types/boss.type';

/**
 * Substring matching, set membership and ordering over the 96 bosses already in memory. None of it
 * is rule-shaped calculation — nothing here scores a boss or derives a number (non-negotiable 9);
 * the moment something does, it belongs in the API.
 */

export interface BossQuery {
  /** Matched case-insensitively against the boss name and every item key in its full loot list. */
  search: string;
  /** A boss matches if it deals **any** of these. Empty means no `deals` filter at all. */
  deals: BossElement[];
  /**
   * Order by resistance against this element, least resistant first. Undefined keeps level order.
   *
   * Explicitly `| undefined` rather than only optional: `exactOptionalPropertyTypes` is on, and
   * clearing the control has to be able to *set* the key back to undefined, not delete it.
   */
  sortElement?: BossElement | undefined;
  /** Reverses the resist order to most-resistant first. Ignored with no `sortElement`. */
  isDescending: boolean;
  /** `min_level ≤ maxLevel`. Undefined means no cap. Never read from the party's level. */
  maxLevel?: number | undefined;
}

export const EMPTY_QUERY: BossQuery = { search: '', deals: [], isDescending: false };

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
 * Filtered and ordered. With no `sortElement` the API's own `min_level asc, name asc` is preserved
 * — the list arrives in that order, and a stable sort on an empty key would only risk disturbing it.
 */
export function selectBosses(bosses: Boss[], query: BossQuery): Boss[] {
  const matched = bosses.filter(
    (boss) =>
      matchesSearch(boss, query.search) &&
      matchesDeals(boss, query.deals) &&
      (query.maxLevel === undefined || boss.minLevel <= query.maxLevel),
  );

  const sortElement = query.sortElement;

  if (sortElement === undefined) return matched;

  const direction = query.isDescending ? -1 : 1;

  // Least resistant first: a −25 sorts above a 0, and a boss resisting the element sorts last
  // rather than being dropped. Level is the tiebreak, always ascending — reversing it would put
  // the highest-level of an equally-soft group first, which is never what was asked for.
  return [...matched].sort(
    (left, right) =>
      direction * (resistAgainst(left, sortElement) - resistAgainst(right, sortElement)) ||
      left.minLevel - right.minLevel,
  );
}
