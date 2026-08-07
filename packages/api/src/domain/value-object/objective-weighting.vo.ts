import { Element } from './element.enum';
import { PlannerObjective } from './planner-objective.enum';
import type { StatCalibrationSet } from './stat-calibration.vo';
import type { StatEntryType } from './stat-vector.vo';
import type { TargetContext } from './target-context.vo';
import type { Vocation } from './vocation.enum';

/**
 * How much a stat is worth towards an objective, against a particular target.
 *
 * **What is proven and what is not — read this before trusting a number out of here.**
 *
 * The element half is *measured*. `docs/explorations/07-damage-formula.md` establishes against
 * 7,179 recorded hits that a target's resistance applies exactly and multiplicatively:
 *
 * ```
 * dealt = floor(base × (1 − resist / 100))
 * ```
 *
 * so `dmg_fire` against a target resisting fire 50% is worth exactly half of `dmg_fire` against one
 * resisting none, and a −25 resistance is a real 1.25× that is never clamped away.
 *
 * The **base roll** is not modelled, and deliberately is not guessed. The client contains no damage
 * roll (combat is server-authoritative — `docs/knowledge-base/wiki/09-api-trpc.md`), and the captures on hand cannot
 * separate the level term from the skill term. So how `atkPct`, `critChance`, `spellDmgPct` and
 * friends combine into a hit is **unknown**, and every stat below that depends on it is declared
 * {@link UNVERIFIED_STAT_KEYS}. A score built from them ranks; it does not predict damage, and
 * nothing here may be presented as dps.
 *
 * **Assumption (ground rule 4), now partly retired.** The hand-written weights below treat one point
 * of `atkPct` as one point of `critChance`. Roadmap 32's controlled respec runs measured four of
 * those terms and the assumption does not hold — `atkPct` is worth about **1.8×** what a point of an
 * element damage stat is. Where a {@link StatCalibrationSet} is supplied, the measured number wins;
 * where it is not, the flat assumption still governs and still ranks rather than predicts.
 *
 * **The two scales are not identical, deliberately.** A calibrated weight is *percent of damage per
 * stat point* (0.56 to 1.56 across everything measured); a flat weight is a unitless 0.5 or 1. They
 * are the same order of magnitude, which is what makes a partial calibration usable at all, but a
 * score mixing them is still a ranking and still not a damage figure. Nothing here may be presented
 * as dps — see above.
 */

/**
 * Named once, like `FIGHT_DURATION`: any figure that leans on how stats turn into damage has to say
 * so under this exact key. Resistance is measured; the base roll is not modelled at all.
 */
export const DAMAGE_MODEL = 'damageModel';

/**
 * Terms whose contribution to a hit is not derivable from anything measured. Any score they enter
 * carries them in `unverifiedFields` — the mechanism doc 06 established for
 * `expectedFightDurationMs`.
 *
 * **This list and the calibration table are not complements**, and `attackSpeedPct` is the case that
 * proves it. It carries a measured weight of exactly 0 and stays here, because a number is not an
 * understanding: the stat provably works (swings ~11% more frequent, confirmed against damage
 * timing as well as the `fx.atk` frame) and provably buys no damage.
 *
 * It briefly left this list on 2026-08-06 and was **put back the same day**. The explanation that
 * removed it — damage per attack falling by what the rate rises — was circular, since damage per
 * attack is total damage over attack count. Roadmap 38 measured *what* happens; roadmap 49 owns
 * *why*. Removing a key from here needs a mechanism, and an arithmetic identity is not one.
 */
export const UNVERIFIED_STAT_KEYS: ReadonlyArray<string> = [
  'atkPct',
  'atk',
  'critChance',
  'critDmg',
  'spellDmgPct',
  'attackSpeedPct',
  'attackSpeed',
  'weaponAttack',
  'execute',
  'element.atk',
];

/** Flat, element-agnostic weights per objective. Element-tagged keys are handled separately. */
const FLAT_WEIGHTS: Readonly<Record<PlannerObjective, Readonly<Record<string, number>>>> = {
  [PlannerObjective.DPS]: {
    atkPct: 1,
    atk: 1,
    spellDmgPct: 1,
    critChance: 1,
    critDmg: 0.5,
    attackSpeedPct: 1,
    weaponAttack: 1,
    execute: 0.5,
  },
  [PlannerObjective.SUSTAIN]: {
    lifeLeech: 1,
    manaLeech: 1,
    hpRegen: 1,
    hpRegenPct: 1,
    spellHealPct: 1,
    spellHealing: 1,
    manaPct: 0.5,
  },
  [PlannerObjective.EHP]: {
    hpPct: 1,
    maxHp: 1,
    armor: 1,
    armorFlat: 1,
    def: 0.5,
    defFlat: 0.5,
    protectAll: 1,
  },
  [PlannerObjective.XP_PER_HOUR]: { expPct: 1, exp: 1 },
  [PlannerObjective.GOLD_PER_HOUR]: { lootPct: 1, loot: 1, gold: 1 },
};

/**
 * `dmg_fire`, `absorb_ice`, `protectEarth` — a stat that only counts against certain elements.
 *
 * **`absorb_<element>` is the spelling that wins.** It is what `talent_node_effect`, `imbuement` and
 * `expandEffectKey` all use, and the rolled `Protect <Element>` attributes are mapped onto it at
 * flattening time. `protect<Element>` is kept here as an alias rather than dropped: it is the shape
 * the game's own label produces, and a source spelling it that way must price identically instead of
 * silently scoring zero — which is exactly what the six rolled protections used to do.
 */
function elementOf(statKey: string): Element | undefined {
  return Object.values(Element).find(
    (element) =>
      statKey === `dmg_${element}` ||
      statKey === `absorb_${element}` ||
      statKey === `absorb.${element}` ||
      statKey.toLowerCase() === `protect${element}` ||
      statKey.toLowerCase() === `${element}damage`,
  );
}

function isOffensive(statKey: string): boolean {
  return statKey.startsWith('dmg_') || statKey.toLowerCase().endsWith('damage');
}

/** Who holds the stat, and what has been measured — both optional, both change the answer. */
export type WeightingOptionsType = {
  /**
   * Measured weights. Absent or missing the key means the hand-written weight governs, so a partial
   * calibration is usable and no caller has to wait for the table to be complete.
   */
  calibrations?: StatCalibrationSet | undefined;
  /**
   * Whose build the point would be spent on. Only matters for a stat whose measured worth differs by
   * holder — `special_tactics` is the case in hand.
   */
  vocation?: Vocation | undefined;
};

/**
 * The weight of one point of `statKey` towards `objective` against `context`.
 *
 * Offensive element stats are scaled by the target's resistance — the proven half. Defensive
 * element stats are scaled by the share of incoming damage that actually arrives as that element,
 * so absorbing an element the target never deals is correctly worth nothing.
 *
 * A calibrated weight **replaces the flat term and keeps the resistance scaling**: resistance is
 * measured independently (`docs/explorations/07-damage-formula.md`, 7,179 hits) and a run pair
 * fought on one hunt says nothing about it. So a calibrated `dmg_holy` against a 50%-resist target
 * is worth half its calibrated value, exactly as an uncalibrated one would be.
 */
export function weightFor(
  statKey: string,
  objective: PlannerObjective,
  context: TargetContext,
  options?: WeightingOptionsType,
): number {
  const element = elementOf(statKey);
  const calibrated = options?.calibrations?.find(statKey, objective, options.vocation)?.weight;

  if (element !== undefined) {
    if (isOffensive(statKey)) {
      return objective === PlannerObjective.DPS
        ? (calibrated ?? 1) * Math.max(1 - context.resistances[element] / 100, 0)
        : 0;
    }

    return objective === PlannerObjective.EHP
      ? (calibrated ?? 1) * context.incomingDamageMix[element]
      : 0;
  }

  return calibrated ?? FLAT_WEIGHTS[objective][statKey] ?? 0;
}

/**
 * Whether *any* objective knows how to price this key at all.
 *
 * **A zero weight and an absent weight are different facts.** `attackSpeedPct` calibrated at exactly
 * 0 is a measurement — the stat works and buys no damage. `onslaught` at 0 is an admission that
 * nothing has ever priced it. Both contribute nothing to a score, and conflating them is how 14
 * rolled attributes stayed worthless without anyone noticing.
 *
 * Deliberately asked across all objectives rather than one: `lifeLeech` is unpriced *for DPS* and
 * that is just what an objective means. The defect worth surfacing is a key no objective prices.
 */
export function isPricedByAnyObjective(statKey: string, options?: WeightingOptionsType): boolean {
  if (elementOf(statKey) !== undefined) return true;

  return Object.values(PlannerObjective).some(
    (objective) =>
      FLAT_WEIGHTS[objective][statKey] !== undefined ||
      options?.calibrations?.find(statKey, objective, options.vocation) !== undefined,
  );
}

export type WeightedScoreType = {
  /** The weighted sum. Never a damage figure — see this module's doc comment. */
  score: number;
  /** Which unverified terms actually contributed, so the caller can name them. */
  unverified: string[];
  /** Which terms a measured weight priced, so a caller can say what rests on data and what does not. */
  calibrated: string[];
  /**
   * Terms no objective prices at all — carried by the build and contributing nothing, because
   * nothing knows what they are worth. Not the same as scoring zero; see
   * {@link isPricedByAnyObjective}.
   */
  unweighted: string[];
};

/** Scores a stat delta towards an objective, and reports which unverified terms it leaned on. */
export function scoreStatDelta(
  delta: ReadonlyArray<StatEntryType>,
  objective: PlannerObjective,
  context: TargetContext,
  options?: WeightingOptionsType,
): WeightedScoreType {
  let score = 0;
  const unverified = new Set<string>();
  const calibrated = new Set<string>();
  const unweighted = new Set<string>();

  for (const entry of delta) {
    const weight = weightFor(entry.statKey, objective, context, options);

    // A calibrated 0 still counts as calibrated: `attackSpeedPct` measuring no damage gain is a
    // result, and reporting it as unpriced would lose exactly the finding that produced it.
    if (options?.calibrations?.find(entry.statKey, objective, options.vocation) !== undefined) {
      calibrated.add(entry.statKey);
    }

    // Reported before the skip below, so a key worth nothing to anyone is visible even at zero.
    if (!isPricedByAnyObjective(entry.statKey, options)) {
      unweighted.add(entry.statKey);
    }

    if (weight === 0 || entry.value === 0) continue;

    score += entry.value * weight;

    if (UNVERIFIED_STAT_KEYS.includes(entry.statKey)) {
      unverified.add(entry.statKey);
    }
  }

  return {
    score,
    unverified: [...unverified].sort(),
    calibrated: [...calibrated].sort(),
    unweighted: [...unweighted].sort(),
  };
}
