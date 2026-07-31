import { Element } from './element.enum';
import { PlannerObjective } from './planner-objective.enum';
import type { StatEntryType } from './stat-vector.vo';
import type { TargetContext } from './target-context.vo';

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
 * roll (combat is server-authoritative — `wiki/09-api-trpc.md`), and the captures on hand cannot
 * separate the level term from the skill term. So how `atkPct`, `critChance`, `spellDmgPct` and
 * friends combine into a hit is **unknown**, and every stat below that depends on it is declared
 * {@link UNVERIFIED_STAT_KEYS}. A score built from them ranks; it does not predict damage, and
 * nothing here may be presented as dps.
 *
 * **Assumption (ground rule 4):** within one objective, weighted stat points are commensurable and
 * additive — one point of `atkPct` is treated as one point of `critChance`. That is what makes a
 * ranking possible at all without the formula, and it is exactly what the data collection in
 * `docs/damage-formula-data-collection.md` would replace.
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

/** `dmg_fire`, `absorb_ice`, `protectEarth` — a stat that only counts against certain elements. */
function elementOf(statKey: string): Element | undefined {
  return Object.values(Element).find(
    (element) =>
      statKey === `dmg_${element}` ||
      statKey === `absorb_${element}` ||
      statKey === `absorb.${element}` ||
      statKey.toLowerCase() === `${element}damage`,
  );
}

function isOffensive(statKey: string): boolean {
  return statKey.startsWith('dmg_') || statKey.toLowerCase().endsWith('damage');
}

/**
 * The weight of one point of `statKey` towards `objective` against `context`.
 *
 * Offensive element stats are scaled by the target's resistance — the proven half. Defensive
 * element stats are scaled by the share of incoming damage that actually arrives as that element,
 * so absorbing an element the target never deals is correctly worth nothing.
 */
export function weightFor(
  statKey: string,
  objective: PlannerObjective,
  context: TargetContext,
): number {
  const element = elementOf(statKey);

  if (element !== undefined) {
    if (isOffensive(statKey)) {
      return objective === PlannerObjective.DPS
        ? Math.max(1 - context.resistances[element] / 100, 0)
        : 0;
    }

    return objective === PlannerObjective.EHP ? context.incomingDamageMix[element] : 0;
  }

  return FLAT_WEIGHTS[objective][statKey] ?? 0;
}

export type WeightedScoreType = {
  /** The weighted sum. Never a damage figure — see this module's doc comment. */
  score: number;
  /** Which unverified terms actually contributed, so the caller can name them. */
  unverified: string[];
};

/** Scores a stat delta towards an objective, and reports which unverified terms it leaned on. */
export function scoreStatDelta(
  delta: ReadonlyArray<StatEntryType>,
  objective: PlannerObjective,
  context: TargetContext,
): WeightedScoreType {
  let score = 0;
  const unverified = new Set<string>();

  for (const entry of delta) {
    const weight = weightFor(entry.statKey, objective, context);

    if (weight === 0 || entry.value === 0) continue;

    score += entry.value * weight;

    if (UNVERIFIED_STAT_KEYS.includes(entry.statKey)) {
      unverified.add(entry.statKey);
    }
  }

  return { score, unverified: [...unverified].sort() };
}
