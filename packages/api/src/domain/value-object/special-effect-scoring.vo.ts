import type { FilterPreset } from './filter-preset.vo';
import { Element } from './element.enum';
import { PlannerObjective } from './planner-objective.enum';
import { SpecialUnratedReason } from './special-unrated-reason.enum';
import type { TargetContext } from './target-context.vo';

/**
 * The assumption `special_execute` rests on, named the way `FIGHT_DURATION` and `DAMAGE_MODEL` are.
 *
 * **It is permanent, not provisional.** `combat-event.entity.ts` records `killed` but never the
 * target's remaining HP, so the share of a fight spent under the execute threshold is unrecoverable
 * from any capture, existing or future. Flat damage over the fight is the only closed form
 * available, and every score built on it says so.
 */
export const EXECUTE_WINDOW = 'executeWindowShare';

/** The share of a monster's health the execute bonus applies below — 25%, straight off the node. */
const EXECUTE_THRESHOLD = 0.25;

/** A chained auto-attack lands at 60% of the original hit, stated identically on wand and rod. */
const CHAIN_DAMAGE_SHARE = 0.6;

export type SpecialScoreType =
  | { kind: 'scored'; value: number; unverified: ReadonlyArray<string> }
  | { kind: 'unrated'; reason: SpecialUnratedReason };

/**
 * What one rank of a `special_*` effect is worth, on the **blue scale**.
 *
 * ## Why there is a second scale at all
 *
 * There is **no measured conversion between an additive stat point and a special effect**. Roadmap
 * 32 is the item that existed to find one, and it did not: it measured six stats, none of which
 * prices a cleave against a point of `atkPct`. Painting both on one ramp would be exactly the
 * confidently-wrong ranking roadmap 10 rejected, so specials score separately and the two numbers
 * are never summed.
 *
 * ## The unit
 *
 * A blue score is a **percentage gain in whatever the filter's objective measures** — output for a
 * damage filter, effective HP for a defensive one. That keeps one unit per scale: an effect outside
 * the objective is unrated rather than converted, so cleave never gets averaged against dodge.
 *
 * ## What each effect composes with
 *
 * Every formula below leans on something already established, which is what separates these from
 * guesses:
 *
 * - **`special_slash` / `special_chain`** read `monsterCount` straight off the target context —
 *   `maxAlive` for a hunt and 1 for a single monster. Against one target a cleave is worth exactly
 *   nothing, and the context already knows that. (The roadmap calls this field `concurrentTargets`;
 *   the code has always called it `monsterCount`.)
 * - **`special_element_pierce`** composes with the proven resistance law
 *   (`docs/explorations/07-damage-formula.md`, `dealt = floor(base × (1 − resist/100))` over 7,179
 *   hits). Ignoring `p` of a resistance `R` moves the multiplier from `1 − R` to `1 − R(1 − p)`, so
 *   against a zero-resist target it is worth nothing — which is the honest answer, not a shortfall.
 * - **`special_precision`** is a flat chance of a second full attack, so its value *is* the
 *   percentage output gain.
 * - **`special_dodge`** is a flat chance to take zero, so effective HP scales by `1/(1 − p)`.
 * - **`special_execute`** is the one that cannot be measured, only assumed — see {@link
 *   EXECUTE_WINDOW}.
 *
 * Everything else comes back unrated with a reason.
 */
export function scoreSpecialEffect(input: {
  statKey: string;
  /** The effect's own per-rank value, as the game states it — `40` for a 40% cleave. */
  value: number;
  preset: FilterPreset;
  context: TargetContext;
}): SpecialScoreType {
  const emphasis = input.preset.emphasisFor(input.statKey);

  if (emphasis === 0) {
    return { kind: 'unrated', reason: SpecialUnratedReason.NOT_ASKED_FOR };
  }

  const unratedReason = PERMANENTLY_UNRATED[input.statKey];

  if (unratedReason !== undefined) return { kind: 'unrated', reason: unratedReason };

  const model = SCORED_SPECIALS[input.statKey];

  // An effect key no model covers is unrated rather than silently zero. A new `special_*` in a
  // future patch lands here and says so, instead of quietly ranking at nothing.
  if (model === undefined) {
    return { kind: 'unrated', reason: SpecialUnratedReason.NOT_MODELLED };
  }

  if (model.objective !== input.preset.objective) {
    return { kind: 'unrated', reason: SpecialUnratedReason.NOT_ASKED_FOR };
  }

  const gain = model.gain(input.value, input.context, input.preset);

  if (gain <= 0) return { kind: 'scored', value: 0, unverified: model.unverified };

  return { kind: 'scored', value: emphasis * gain, unverified: model.unverified };
}

type SpecialModelType = {
  /** Which objective this effect contributes to. Under any other, it is not what was asked for. */
  objective: PlannerObjective;
  /** Percentage gain in that objective's measure, per rank. */
  gain: (value: number, context: TargetContext, preset: FilterPreset) => number;
  unverified: ReadonlyArray<string>;
};

const SCORED_SPECIALS: Readonly<Record<string, SpecialModelType>> = {
  /** "6% chance to fire a SECOND full shot" — the chance is the output gain. */
  special_precision: {
    objective: PlannerObjective.DPS,
    gain: (value) => value,
    unverified: [],
  },
  /** "Melee strikes cleave the monsters ADJACENT to the target for 40% of the damage." */
  special_slash: {
    objective: PlannerObjective.DPS,
    gain: (value, context) => value * extraTargets(context),
    unverified: [],
  },
  /** "The auto-attack JUMPS to +1 nearby monster (60% of the damage)" — one extra jump per rank. */
  special_chain: {
    objective: PlannerObjective.DPS,
    gain: (value, context) => CHAIN_DAMAGE_SHARE * 100 * Math.min(value, extraTargets(context)),
    unverified: [],
  },
  /** "Ignores 20% of the monster's elemental resistance" — exactly the proven resistance law. */
  special_element_pierce: {
    objective: PlannerObjective.DPS,
    gain: (value, context, preset) => {
      const resistance = weightedResistance(context, preset);

      if (resistance <= 0) return 0;

      const pierced = resistance * (value / 100);

      // `(1 − (R − pierced)) / (1 − R) − 1`, as a percentage.
      return (pierced / (1 - resistance)) * 100;
    },
    unverified: [],
  },
  /**
   * "+40% damage on monsters below 25% of HP." Flat damage over the fight puts the target under the
   * threshold for a quarter of it — the assumption named in {@link EXECUTE_WINDOW}, which no capture
   * can ever check.
   */
  special_execute: {
    objective: PlannerObjective.DPS,
    gain: (value) => value * EXECUTE_THRESHOLD,
    unverified: [EXECUTE_WINDOW],
  },
  /** "10% chance to take 0 damage" — effective HP scales by `1/(1 − p)`. */
  special_dodge: {
    objective: PlannerObjective.EHP,
    gain: (value) => {
      const probability = value / 100;

      if (probability >= 1) return 0;

      return (1 / (1 - probability) - 1) * 100;
    },
    unverified: [],
  },
};

/**
 * The three the roadmap commits to scoring at **nothing**, plus Battle Instinct.
 *
 * Battle Instinct is not in that list and is not scored here either: "+6 def per monster in melee
 * range" is documented, but `def` has no calibrated weight and inventing one to colour a single
 * knight node would be exactly the kind of unmeasured assertion this scale exists to avoid.
 */
const PERMANENTLY_UNRATED: Readonly<Record<string, SpecialUnratedReason>> = {
  special_tactics: SpecialUnratedReason.UNDOCUMENTED,
  special_momentum: SpecialUnratedReason.NOT_MODELLED,
  special_gift_of_life: SpecialUnratedReason.NOT_COLLECTED,
  special_battle_instinct: SpecialUnratedReason.NOT_MODELLED,
};

/** How many targets beyond the one being hit. Zero against a single monster, by construction. */
function extraTargets(context: TargetContext): number {
  return Math.max(context.monsterCount - 1, 0);
}

/**
 * The resistance a pierce actually pierces, as a fraction.
 *
 * Averaged over the elements the **filter** asks for, because that is what the character will be
 * dealing. With no element in the filter — an element-agnostic damage preset — it falls back to the
 * mean across all elements, which is the only unbiased answer available.
 */
function weightedResistance(context: TargetContext, preset: FilterPreset): number {
  const elements = Object.values(Element);
  const asked = elements.filter((element) => preset.emphasisFor(`dmg_${element}`) > 0);
  const considered = asked.length > 0 ? asked : elements;

  const total = considered.reduce((sum, element) => sum + context.resistances[element], 0);

  return total / considered.length / 100;
}
