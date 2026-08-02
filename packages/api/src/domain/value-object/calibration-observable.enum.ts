/**
 * What a calibrated weight was actually measured on.
 *
 * Recorded per weight because **damage rate resolved only one of the four stats measured in roadmap
 * 32**. `critChance` needed a crit rate, `attackSpeedPct` needed the attack interval, and `dmg_holy`
 * needed damage per hit — which carries a 1.2% per-run spread against 7.7% for the same element's
 * dps. A weight whose observable is unrecorded cannot be audited, re-derived, or compared against a
 * later measurement of the same stat.
 *
 * See `measurements/2026-08-01-ab-stat-weights.md`, "Measure the direct observable".
 */
export enum CalibrationObservable {
  /** Damage per second for one character, over the capture's homogeneous segment. */
  DAMAGE_RATE = 'damage_rate',
  /**
   * Mean damage of one element per hit of that element. Divides out attack rate, uptime and kiting,
   * which is where nearly all the between-run variance lives.
   */
  DAMAGE_PER_HIT = 'damage_per_hit',
  /** The share of hits flagged `crit` — a binomial proportion, not a damage sum. */
  CRIT_RATE = 'crit_rate',
  /** `attack_tick.interval_ms`. Measures the stat itself rather than what it is supposed to buy. */
  ATTACK_INTERVAL = 'attack_interval',
  /** Every party member's damage summed. The highest-power damage measure recorded so far. */
  PARTY_DAMAGE_RATE = 'party_damage_rate',
}
