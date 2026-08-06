import { sql } from 'drizzle-orm';

import { statCalibration } from '../schemas/stat-calibration.schema';
import type { SeederContext } from './static-data.seeder';

/**
 * The measured stat weights from roadmap 32's controlled respec A/B runs.
 *
 * Unlike every other seeder here this is **not** game reference data — nothing parses it out of
 * `data/*.json`, because the game does not publish it. It is our own measurement, which is exactly
 * why it is seeded rather than migrated: a number that came from an experiment should be diffable in
 * a pull request next to the runs that produced it.
 *
 * For the same reason it ignores `snapshotId`. A game deploy does not invalidate a measurement taken
 * against the previous one; if a patch changes what a stat is worth, the runs get re-recorded and
 * these constants get edited, deliberately and visibly.
 *
 * **The source of truth is `docs/knowledge-base/stat-weights.md`**, which carries the method,
 * the disqualified runs and the noise floors. Do not edit a weight here without editing it there.
 */

/** Everything measured so far ranks damage; nothing has calibrated `sustain`, `ehp` or the yields. */
const OBJECTIVE = 'dps' as const;

/**
 * Weights are **percent of damage per stat point**, derived from the stat totals on each side of a
 * pair (`snapshot_stat`), never from talent ranks — a weight per point needs the point counts.
 */
const CALIBRATIONS = [
  {
    /**
     * §1. `p_zealot` 8 → 1 moved `atkPct` 22 → 8 for +21.9% physical dps, 95% [1.135, 1.303].
     *
     * The headline result: a plain multiplier over that contrast predicts +13.0%, so `atkPct` is
     * **not** one — fitting `damage ∝ (1 + k · stat)` gives k ≈ 1.79. One point of it is worth
     * roughly 1.8 points of an element damage stat, where the hand-written table scored them equal.
     */
    statKey: 'atkPct',
    vocation: null,
    weight: 1.56,
    intervalLow: 0.96,
    intervalHigh: 2.16,
    observable: 'damage_rate' as const,
    measuredFrom: 22,
    measuredTo: 8,
    captureIds: [13, 14, 15, 17, 18, 19, 20, 21],
    isExplained: true,
  },
  {
    /**
     * §2. `p_aim` 10 → 1 moved `critChance` 5.7 → 1.2 for +3.89 pp of crit rate, 95% [2.26, 5.52].
     *
     * **Derived, not measured as damage.** Damage could not resolve it — the paladin's physical dps
     * carries a 6.0% per-run spread against an expected effect near 5.7% — so the crit *rate* was
     * measured as a binomial proportion and multiplied by the paladin's physical crit multiplier of
     * 2.46×. `make crit-multiplier 38 39 40 41 42 43 44` recomputes that multiplier on these very
     * runs at 2.51×, so the point estimate holds.
     *
     * **The interval does not.** Roadmap 38 gap B established that the multiplier is a ratio of two
     * *mixtures* — the paladin's non-crit damage on one foe is multimodal, so "the non-crit mean"
     * averages at least two abilities — and it swings 1.88× to 2.75× by foe on one character with
     * one weapon. The base multiplier is 1.50× with crit damage stacking on top, and the recorded
     * sources do account for the druid exactly (1.50 + 0.02 against 1.518 measured); what they
     * cannot account for is the per-foe spread. So the interval below carries the crit rate's 95%
     * bounds crossed with that multiplier range, which is wider than the rate alone implies and
     * honest about where the uncertainty actually is.
     */
    statKey: 'critChance',
    vocation: null,
    weight: 1.27,
    intervalLow: 0.44,
    intervalHigh: 2.15,
    observable: 'crit_rate' as const,
    measuredFrom: 5.7,
    measuredTo: 1.2,
    captureIds: [38, 39, 40, 41, 42, 43, 44],
    isExplained: true,
  },
  {
    /**
     * §6b. `p_crusader` 10 → 0 moved `dmg_holy` 21.2 → 6.2 for +9.6% holy damage per hit raw, or
     * +17.0% after adjusting for a physical control that moved 6.8% on a side the respec cannot
     * touch. Fitting the multiplier gives k ≈ 1.0 — `dmg_holy` **is** a plain multiplier, confirmed
     * by three build points whose implied base damage agrees to 0.9%.
     *
     * Measured on damage **per hit**, whose 1.2% per-run spread is six times tighter than the same
     * element's dps. The interval is wide because the B side is one truncated run; three more full
     * ones close it.
     */
    statKey: 'dmg_holy',
    vocation: null,
    weight: 0.94,
    intervalLow: 0.64,
    intervalHigh: 1.13,
    observable: 'damage_per_hit' as const,
    measuredFrom: 21.2,
    measuredTo: 6.2,
    captureIds: [64, 65, 66, 67],
    isExplained: true,
  },
  {
    /**
     * §4 and §4a. `p_rapid` 10 → 1 moved `attackSpeedPct` 15 → 1.5 for **+12.8% attacks and 0%
     * damage**. The attack rate was measured on `attack_tick.interval_ms` — 1724.1 ms against
     * 1951.2 ms, with essentially no variance — so the stat provably works. Physical dps moved
     * −0.2%.
     *
     * **The zero is confirmed. The mechanism is not** — corrected 2026-08-06 after an earlier
     * revision claimed otherwise. `make attack-reconcile captures="30 31 32 33 34 35 36"` re-runs
     * what is solid:
     *
     * - **The stat is genuinely applied.** Two independent measures agree on the swing cadence —
     *   the `fx.atk` frame (1805 ms fast, 2007 ms slow) and the median gap between damage bursts
     *   (1796 ms, 1999 ms). Swings really are ~11% more frequent, so this is not a display bug.
     * - **It is not a reporting gap.** No combat event kind appears on one arm and not the other.
     * - **Damage per hit is unchanged** (448 against 453), so the shortfall is in hits, not in what
     *   a hit is worth.
     *
     * The withdrawn explanation was that damage per attack falls by what the rate rises. That is
     * circular — damage per attack *is* total damage over attack count, so it shrinks by
     * construction when the denominator grows and the numerator does not.
     *
     * The leading candidate is the game's own rule: attack speed scales **the basic hit only**
     * (`docs/knowledge-base/wiki/01-tiers-raridade.md:160`), and the paladin fires ~118 attack
     * spells per five-minute run on fixed 4 s and 8 s cooldowns — `exori dir san`/`dir moe`/`gran
     * con`, identical counts on both arms. A faster basic attack cannot move the spell half. It is
     * a candidate and not a finding: a rough two-equation fit puts basic attacks near half of
     * physical hits, which predicts about +5% and not the measured 0%.
     *
     * So `isExplained` stays **false** and `attackSpeedPct` stays in `UNVERIFIED_STAT_KEYS`. The
     * weight of 0 is what 13.5 points bought in this party on this hunt and is safe to score with;
     * it is not safe to generalise. Roadmap 49 owns what is left.
     */
    statKey: 'attackSpeedPct',
    vocation: null,
    weight: 0,
    intervalLow: null,
    intervalHigh: null,
    observable: 'attack_interval' as const,
    measuredFrom: 15,
    measuredTo: 1.5,
    captureIds: [30, 31, 32, 33, 34, 35, 36],
    isExplained: false,
  },
  {
    /**
     * §3. `k_tactics` 10 → 3 on the **knight** for +3.9% party dps, 95% [1.004, 1.075] — 0.56% per
     * rank. Revised down from +5.0% when two fresh controls landed above the eleven-hour-older set;
     * against those two alone it is +2.4% and does not clear zero.
     *
     * Measured on **party** damage rate, not the knight's own: all three characters rose and the
     * knight's tanking share did not move, so the mechanism is the whole engagement tightening.
     */
    statKey: 'special_tactics',
    vocation: 'knight' as const,
    weight: 0.56,
    intervalLow: 0.06,
    intervalHigh: 1.07,
    observable: 'party_damage_rate' as const,
    measuredFrom: 10,
    measuredTo: 3,
    captureIds: [57, 58, 59, 60, 42, 43, 44, 61, 62],
    isExplained: true,
  },
  {
    /**
     * §5. The same node on the **paladin**, 10 → 0: −0.9% party dps, 95% [0.955, 1.028].
     *
     * A genuine negative result, not a failure to measure — ten ranks change party throughput by
     * less than about ±3%. **This row is why the table is keyed on vocation.** A flat
     * `statKey → number` cannot hold both this and the knight's +3.9%, and averaging them would
     * describe neither character.
     */
    statKey: 'special_tactics',
    vocation: 'paladin' as const,
    weight: -0.09,
    intervalLow: -0.45,
    intervalHigh: 0.28,
    observable: 'party_damage_rate' as const,
    measuredFrom: 10,
    measuredTo: 0,
    captureIds: [46, 49, 52, 53, 42, 43, 44],
    isExplained: true,
  },
] as const;

/** The date the record was compiled. One instant for the set — they are one body of work. */
const MEASURED_AT = new Date('2026-08-02T00:00:00.000Z');

export async function seedStatCalibrations({ db }: SeederContext): Promise<void> {
  await db
    .insert(statCalibration)
    .values(
      CALIBRATIONS.map((calibration) => ({
        ...calibration,
        objective: OBJECTIVE,
        captureIds: [...calibration.captureIds],
        measuredAt: MEASURED_AT,
      })),
    )
    .onConflictDoUpdate({
      target: [statCalibration.statKey, statCalibration.objective, statCalibration.vocation],
      set: {
        weight: sql`excluded.weight`,
        intervalLow: sql`excluded.interval_low`,
        intervalHigh: sql`excluded.interval_high`,
        observable: sql`excluded.observable`,
        measuredFrom: sql`excluded.measured_from`,
        measuredTo: sql`excluded.measured_to`,
        captureIds: sql`excluded.capture_ids`,
        isExplained: sql`excluded.is_explained`,
        measuredAt: sql`excluded.measured_at`,
        updatedAt: sql`now()`,
      },
    });
}
