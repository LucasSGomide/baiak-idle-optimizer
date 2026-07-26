import { BadRequestException } from '@nestjs/common';

/**
 * Rarity tier 0–5. Domain twin of the `Tier` Postgres enum — values must stay identical (gotcha
 * #3 keeps the declarations separate); shared `enumName` is `'Tier'` (gotcha #2).
 */
export enum Tier {
  COMMON = 'common',
  UNCOMMON = 'uncommon',
  RARE = 'rare',
  EPIC = 'epic',
  LEGENDARY = 'legendary',
  MYTHICAL = 'mythical',
}

const TIER_BY_INDEX: readonly Tier[] = [
  Tier.COMMON,
  Tier.UNCOMMON,
  Tier.RARE,
  Tier.EPIC,
  Tier.LEGENDARY,
  Tier.MYTHICAL,
];

/** The game API reports tiers as `0..5`. */
export function tierFromGameIndex(index: number): Tier {
  const tier = TIER_BY_INDEX[index];

  if (tier === undefined) {
    throw new BadRequestException(`Unknown rarity tier index ${index}`);
  }

  return tier;
}
