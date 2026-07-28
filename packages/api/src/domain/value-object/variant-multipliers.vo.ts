import { BadRequestException } from '@nestjs/common';

import { TargetVariant } from './target-variant.enum';

/** Percentages, as the server states them: `100` leaves a stat alone, `200` doubles it. */
export type VariantMultipliersPropsType = {
  hp: number;
  atk: number;
  def: number;
  exp: number;
};

/** The snapshot's key for each variant — `stageBoss`, not `stage_boss`. */
const SNAPSHOT_KEY: Record<TargetVariant, string> = {
  [TargetVariant.MONSTER]: 'monster',
  [TargetVariant.BOSS]: 'boss',
  [TargetVariant.STAGE_BOSS]: 'stageBoss',
};

function readPercentage(source: Record<string, unknown>, key: string): number | undefined {
  const value = source[key];

  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/**
 * The server's scaling factors for one variant.
 *
 * `game_snapshot.monster_mult` holds `adminConfig.monsterMult` **verbatim**, so reading it is
 * parsing, not reshaping — nothing here is hardcoded, and a server retune lands the day the next
 * snapshot is seeded. The blob is `{ config: { monster, boss, stageBoss }, defaults: { … } }`;
 * `config` is what the server runs with and `defaults` is the unscaled baseline it fell back from.
 */
export class VariantMultipliers {
  private constructor(private readonly props: VariantMultipliersPropsType) {}

  static create(props: VariantMultipliersPropsType): VariantMultipliers {
    const nonPositive = Object.entries(props).filter(([, value]) => !(value > 0));

    if (nonPositive.length > 0) {
      throw new BadRequestException(
        `Variant multipliers must be positive percentages — got ${nonPositive
          .map(([key, value]) => `${key}=${value}`)
          .join(', ')}`,
      );
    }

    return new VariantMultipliers(Object.freeze({ ...props }));
  }

  static fromSnapshot(monsterMult: unknown, variant: TargetVariant): VariantMultipliers {
    const config = asRecord(asRecord(monsterMult)?.['config']);
    const row = asRecord(config?.[SNAPSHOT_KEY[variant]]);

    if (row === undefined) {
      throw new BadRequestException(
        `The snapshot's monster_mult declares no "${SNAPSHOT_KEY[variant]}" config`,
      );
    }

    const hp = readPercentage(row, 'hp');
    const atk = readPercentage(row, 'atk');
    const def = readPercentage(row, 'def');
    const exp = readPercentage(row, 'exp');

    if (hp === undefined || atk === undefined || def === undefined || exp === undefined) {
      throw new BadRequestException(
        `The snapshot's monster_mult "${SNAPSHOT_KEY[variant]}" config is missing hp, atk, def or exp`,
      );
    }

    return VariantMultipliers.create({ hp, atk, def, exp });
  }

  /** Multiply a stat by a percentage. `200` doubles, `100` is a no-op. */
  private static apply(value: number, percentage: number): number {
    return (value * percentage) / 100;
  }

  scaleHp(hp: number): number {
    return VariantMultipliers.apply(hp, this.props.hp);
  }

  scaleAttack(damage: number): number {
    return VariantMultipliers.apply(damage, this.props.atk);
  }

  scaleExp(exp: number): number {
    return VariantMultipliers.apply(exp, this.props.exp);
  }

  get hpPercentage(): number {
    return this.props.hp;
  }

  get attackPercentage(): number {
    return this.props.atk;
  }

  get defencePercentage(): number {
    return this.props.def;
  }

  get expPercentage(): number {
    return this.props.exp;
  }
}
