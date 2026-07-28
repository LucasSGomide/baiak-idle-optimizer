import { BadRequestException } from '@nestjs/common';

import { Element } from './element.enum';
import type { ElementProfileType } from './target-context.vo';
import type { VariantMultipliers } from './variant-multipliers.vo';

/**
 * One entry from a monster's `abilities` blob. `element` is deliberately a plain string: the source
 * also uses `healing`, which is not one of the seven damage elements and must be dropped rather
 * than coerced into one.
 */
export type MonsterAbilityType = {
  element: string;
  min: number;
  max: number;
  /** Percent chance the ability fires when its interval comes round. */
  chance: number;
  intervalMs: number;
};

export type MonsterStatsType = {
  hp: number;
  exp: number;
  /** Basic attack damage range. Undefined when the source declares none. */
  dmgMin: number | undefined;
  dmgMax: number | undefined;
  abilities: ReadonlyArray<MonsterAbilityType>;
  resistances: ElementProfileType;
};

export type MonsterProfilePropsType = {
  hp: number;
  exp: number;
  resistances: ElementProfileType;
  /** Expected damage dealt per second, per element. */
  damagePerSecond: ElementProfileType;
};

export type WeightedProfileType = {
  profile: MonsterProfile;
  weight: number;
};

/**
 * **Assumption (ground rule 4):** a monster's basic attack lands on the same cadence its abilities
 * are declared with. 646 of the 933 ability entries in `data/monsters.json` use 2000ms and none of
 * them describes the basic attack, so this is the source's own rhythm rather than a tuned constant.
 * It cancels out of the damage *mix* entirely — it only scales the absolute per-second figures.
 */
export const BASIC_ATTACK_INTERVAL_MS = 2000;

function emptyProfile(): Record<Element, number> {
  return Object.fromEntries(Object.values(Element).map((element) => [element, 0])) as Record<
    Element,
    number
  >;
}

function isElement(value: string): value is Element {
  return (Object.values(Element) as string[]).includes(value);
}

function mean(low: number | undefined, high: number | undefined): number {
  const values = [low, high].filter((value): value is number => value !== undefined);

  if (values.length === 0) return 0;

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * The per-monster numbers a target context is built from, already scaled by the server's variant
 * multipliers. Both builders share it: `fromMonster` wraps one, `fromHunt` averages a pool of them,
 * so neither use case has to import the other (gotcha #4).
 */
export class MonsterProfile {
  private constructor(private readonly props: MonsterProfilePropsType) {}

  static create(props: MonsterProfilePropsType): MonsterProfile {
    if (!(props.hp > 0)) {
      throw new BadRequestException('Monster profile HP must be positive');
    }

    const missing = Object.values(Element).filter(
      (element) =>
        !Number.isFinite(props.resistances[element]) ||
        !Number.isFinite(props.damagePerSecond[element]),
    );

    if (missing.length > 0) {
      throw new BadRequestException(
        `Monster profile is missing the elements ${missing.join(', ')} — the seven-element set is closed`,
      );
    }

    return new MonsterProfile(Object.freeze({ ...props }));
  }

  /**
   * **Assumption (ground rule 4):** an ability contributes `mean(min, max) × chance` every
   * `intervalMs`, and the basic attack contributes `mean(dmgMin, dmgMax)` every
   * {@link BASIC_ATTACK_INTERVAL_MS} as physical. Non-damaging entries (`healing`) contribute
   * nothing — they are not incoming damage and must not dilute the mix.
   *
   * The multipliers scale HP by `hp` and every damage figure by `atk`. `def` is carried on the
   * multipliers but no field of a context consumes it yet.
   */
  static fromStats(stats: MonsterStatsType, multipliers: VariantMultipliers): MonsterProfile {
    const damagePerSecond = emptyProfile();

    const basicHit = mean(stats.dmgMin, stats.dmgMax);
    if (basicHit > 0) {
      damagePerSecond[Element.PHYSICAL] +=
        multipliers.scaleAttack(basicHit) / (BASIC_ATTACK_INTERVAL_MS / 1000);
    }

    for (const ability of stats.abilities) {
      if (!isElement(ability.element) || ability.intervalMs <= 0) continue;

      const perCast = multipliers.scaleAttack(mean(ability.min, ability.max));

      damagePerSecond[ability.element] +=
        (perCast * (ability.chance / 100)) / (ability.intervalMs / 1000);
    }

    return MonsterProfile.create({
      hp: multipliers.scaleHp(stats.hp),
      exp: multipliers.scaleExp(stats.exp),
      resistances: stats.resistances,
      damagePerSecond,
    });
  }

  /**
   * **Assumption (ground rule 4):** a pool is one averaged monster. Resistances and the damage mix
   * are averaged per element and HP and exp are averaged outright, all weighted by spawn share —
   * which is exact for xp/h and gold/h over a long run, and an approximation for a single fight
   * against whichever creature actually spawned.
   */
  static average(weighted: ReadonlyArray<WeightedProfileType>): MonsterProfile {
    if (weighted.length === 0) {
      throw new BadRequestException('Cannot average an empty monster pool');
    }

    const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);

    if (!(total > 0)) {
      throw new BadRequestException('Monster pool weights must sum to a positive share');
    }

    const resistances = emptyProfile();
    const damagePerSecond = emptyProfile();
    let hp = 0;
    let exp = 0;

    for (const { profile, weight } of weighted) {
      const share = weight / total;

      hp += profile.hp * share;
      exp += profile.exp * share;

      for (const element of Object.values(Element)) {
        resistances[element] += profile.resistances[element] * share;
        damagePerSecond[element] += profile.damagePerSecond[element] * share;
      }
    }

    return MonsterProfile.create({ hp, exp, resistances, damagePerSecond });
  }

  get hp(): number {
    return this.props.hp;
  }

  get exp(): number {
    return this.props.exp;
  }

  get resistances(): ElementProfileType {
    return this.props.resistances;
  }

  get damagePerSecond(): ElementProfileType {
    return this.props.damagePerSecond;
  }

  get totalDamagePerSecond(): number {
    return Object.values(Element).reduce(
      (sum, element) => sum + this.props.damagePerSecond[element],
      0,
    );
  }

  /** Shares summing to 1, or all zeroes for a monster that deals no damage at all. */
  get incomingDamageMix(): ElementProfileType {
    const total = this.totalDamagePerSecond;
    const mix = emptyProfile();

    if (total === 0) return mix;

    for (const element of Object.values(Element)) {
      mix[element] = this.props.damagePerSecond[element] / total;
    }

    return mix;
  }
}
