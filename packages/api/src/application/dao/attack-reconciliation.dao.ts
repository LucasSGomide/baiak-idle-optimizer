import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * Roadmap 38 gap A, made re-runnable.
 *
 * `p_rapid` 10 → 1 gives +12.8% attack rate on `attack_tick.interval_ms` and 0% damage
 * (`docs/knowledge-base/stat-weights.md` §4). Four explanations fit that: the extra attacks miss,
 * they are capped, they land outside the recorded window, or they are recorded as something other
 * than a `dealt` combat event. Only the last would make it a *reporting* gap rather than a game
 * mechanic, and telling them apart needs the two tables lined up against each other.
 *
 * So this counts attacks against the damage they produced, per character and wave, and carries
 * `captureId` on every row so the two arms of an A/B pair stay separable. It is a measurement, not
 * a feature: nothing scores off it and no endpoint serves it.
 */

export const ATTACK_RECONCILIATION_DAO = Symbol('AttackReconciliationDao');

/**
 * One `(capture, wave, character)` group.
 *
 * The grain is deliberately below the capture: a wave is the unit the game actually paces, so a
 * ratio that holds per wave is a mechanic and one that only holds pooled is an artefact of how the
 * waves were mixed.
 */
export interface AttackReconciliationRowReadModel {
  captureId: number;
  waveId: number;
  characterId: number;
  characterName: string;
  vocation: Vocation;
  /** `attack_tick` rows — one per auto-attack the game reported. */
  ticks: number;
  /**
   * Mean `interval_ms` across those ticks. Null when the group has no ticks at all, which is a
   * character that dealt damage without the game reporting an attack cadence for it.
   */
  meanIntervalMs: number | null;
  /** Ticks whose own interval contains no `dealt` event by that character. The "they miss" arm. */
  emptyTicks: number;
  /** `dealt` events by this character in this wave, whether or not a tick accounts for them. */
  dealt: number;
  /** Of those, the ones falling inside some tick's interval. */
  matched: number;
  /**
   * The rest. Reported rather than dropped: damage arriving with no attack behind it is exactly
   * what a second, unrecorded damage source would look like.
   */
  unmatched: number;
  /**
   * Summed `amount` over {@link matched}, counting only events that carried one. Divided by
   * {@link ticks} it is damage per attack — the number that has to move if more attacks are to mean
   * more damage.
   */
  matchedAmount: number;
  /**
   * The same total, split by what produced the hit. This is the measurement roadmap 38 could not
   * make: `wiki/01-tiers-raridade.md:160` says attack speed scales the **basic hit only**, and
   * pooled damage per attack is diluted by a spell rotation on fixed cooldowns that does not care
   * about swing rate.
   */
  matchedAmountBySource: MatchedAmountBySourceReadModel;
  /** Matched `basic` hits. Carried so a roll-up can weight one group's cadence against another. */
  basicHits: number;
  /**
   * Median gap between consecutive `basic` hits, in milliseconds — the swing cadence read off the
   * damage rather than off `attack_tick`.
   *
   * The cross-check on {@link matchedAmountBySource}, not a second way of computing it. On the
   * `p_rapid` slow arm the swing period (1951 ms) sat within 50 ms of the effective cast period, so
   * a window that separated the two by timing alone could not work; `source_kind` separates them,
   * and this says whether the halves it produced have the cadences they should.
   *
   * Null when the group holds fewer than two basic hits, which is one gap short of a median.
   */
  basicGapMedianMs: number | null;
}

/**
 * **`unattributed` is its own bucket and never folds into `basic`.** `combatlog` does not name the
 * source; attribution comes from `fx.projectile.missileId`, which exists for things that fly and
 * not for melee, and the 72 captures recorded before those frames were kept can never be
 * back-filled. Adding unattributed damage to the basic half would manufacture exactly the finding
 * roadmap 49 is testing for.
 */
export interface MatchedAmountBySourceReadModel {
  basic: number;
  spell: number;
  weaponElement: number;
  unattributed: number;
}

export interface AttackReconciliationDao {
  /**
   * Empty for an empty id list, and for ids no capture carries — this answers "what do these
   * captures show", never "does this capture exist".
   *
   * A group appears when *either* table has rows for it, so a character who attacked into nothing
   * comes back with `dealt: 0` rather than vanishing, and one whose damage no tick explains comes
   * back with `ticks: 0`.
   */
  listReconciliation(captureIds: number[]): Promise<AttackReconciliationRowReadModel[]>;
}
