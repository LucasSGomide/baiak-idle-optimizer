import { BadRequestException } from '@nestjs/common';

/**
 * Domain twin of the `ImbuementTier` Postgres enum — values must stay identical (gotcha #3 keeps
 * the declarations separate); shared `enumName` is `'ImbuementTier'` (gotcha #2).
 */
export enum ImbuementTier {
  BASIC = 'basic',
  INTRICATE = 'intricate',
  POWERFUL = 'powerful',
}

const IMBUEMENT_TIER_BY_INDEX: Readonly<Record<number, ImbuementTier>> = {
  1: ImbuementTier.BASIC,
  2: ImbuementTier.INTRICATE,
  3: ImbuementTier.POWERFUL,
};

/** The game API reports imbuement tiers as `1=Basic, 2=Intricate, 3=Powerful`. */
export function imbuementTierFromGameIndex(index: number): ImbuementTier {
  const tier = IMBUEMENT_TIER_BY_INDEX[index];

  if (tier === undefined) {
    throw new BadRequestException(`Unknown imbuement tier index ${index}`);
  }

  return tier;
}
