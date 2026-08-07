import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { CombatlogEntryType, FxHitType } from './capture-frame.mapper';

/**
 * How far apart the two channels may report the same strike. `fx.hit` and the `combatlog` entry it
 * belongs to are the same event on two sockets, so the offset is jitter rather than a duration —
 * measured at a few milliseconds. 500 ms is the window explorations/08 matched 1,323 hits under.
 */
export const HIT_MATCH_WINDOW_MS = 500;

/**
 * `fx.hit.targetId` for the party's own damage taken. It identifies no mob, so it is never linked.
 */
const SELF_TARGET_ID = 0;

/** The three fields both channels report for the same strike, joined into one bucket key. */
function bucketKey(amount: number | undefined, element: string | undefined, crit: boolean): string {
  return `${amount ?? 'none'}|${element ?? 'none'}|${crit ? 'c' : '-'}`;
}

/**
 * Links each `combatlog` entry to the `fx.hit` it is the other half of, so a combat event can carry
 * the per-mob id the combatlog never states — and so source attribution, which lands on the hit,
 * has a row to land on.
 *
 * **The rule is symmetric uniqueness, not nearest-in-time.** Within a bucket of
 * `(amount, element, crit)` — the only fields both channels report — a hit links to an entry when
 * that entry is the *only* candidate within the window and the hit is the only candidate for it.
 * Anything else stays unlinked: a foe instance guessed onto the wrong row is worse than a null,
 * and nearest-preceding matching is the exact rule that failed on the cast side (explorations/08).
 *
 * Only `dealt` entries participate. `taken` is the party being hit, and its `fx.hit` carries
 * `targetId` 0 — an id for nobody — while `heal`/`potion` have no hit frame at all.
 *
 * Pure, and shared by the load and the re-load, so a re-loaded capture links identically.
 */
export function linkHitsToEntries(
  entries: readonly CombatlogEntryType[],
  hits: readonly FxHitType[],
): Map<CombatlogEntryType, FxHitType> {
  const entriesByBucket = new Map<string, CombatlogEntryType[]>();

  for (const entry of entries) {
    if (entry.kind !== CombatEventKind.DEALT) continue;

    const key = bucketKey(entry.amount, entry.element, entry.crit);

    entriesByBucket.set(key, [...(entriesByBucket.get(key) ?? []), entry]);
  }

  const hitsByBucket = new Map<string, FxHitType[]>();

  for (const hit of hits) {
    if (hit.targetId === SELF_TARGET_ID) continue;

    const key = bucketKey(hit.amount, hit.element, hit.crit);

    hitsByBucket.set(key, [...(hitsByBucket.get(key) ?? []), hit]);
  }

  const linked = new Map<CombatlogEntryType, FxHitType>();

  for (const [key, bucketHits] of hitsByBucket) {
    const bucketEntries = entriesByBucket.get(key) ?? [];

    for (const hit of bucketHits) {
      const candidates = bucketEntries.filter((entry) => within(entry.at, hit.at));

      if (candidates.length !== 1) continue;

      const [entry] = candidates;

      if (entry === undefined) continue;

      // The other direction of the same test: an entry two hits could both claim is ambiguous, and
      // the hit that happened to be iterated first must not win it.
      if (bucketHits.filter((other) => within(entry.at, other.at)).length !== 1) continue;

      linked.set(entry, hit);
    }
  }

  return linked;
}

function within(left: Date, right: Date): boolean {
  return Math.abs(left.getTime() - right.getTime()) <= HIT_MATCH_WINDOW_MS;
}
