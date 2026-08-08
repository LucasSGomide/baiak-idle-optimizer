import { formatDecimal } from '@/shared/lib/number.util';

import type { Boss, Rarity } from '../types/boss.type';

/**
 * Display formatting only (non-negotiable 9). Nothing here derives a figure — effective HP was
 * multiplied by the API, the loot arrived already ordered, and `null` renders as an em dash so
 * "unknown" can never be read as zero.
 */

export const UNKNOWN = '—';

/**
 * Effective HP rests on a single bosstiary reading (roadmap 37, Blockers). The card says so rather
 * than printing it like a figure the game states.
 */
export const EFFECTIVE_HP_HINT =
  'Derived: the bundle’s base HP times 4.5, the ratio the in-game bosstiary shows for Oberon. Not a value the game states.';

export function formatNumber(value: number | null): string {
  return value === null ? UNKNOWN : formatDecimal(value);
}

/** The two source fields are independent, so a boss missing either reports no range at all. */
export function formatDamageRange(boss: Boss): string {
  if (boss.dmgMin === null || boss.dmgMax === null) return UNKNOWN;

  return `${formatDecimal(boss.dmgMin)}–${formatDecimal(boss.dmgMax)}`;
}

const RARITY_LABEL: Record<Rarity, string> = {
  bane: 'Bane',
  archfoe: 'Archfoe',
  nemesis: 'Nemesis',
};

export function rarityLabel(rarity: Rarity): string {
  return RARITY_LABEL[rarity] ?? rarity;
}

/** Positive is resistant, negative is vulnerable — the sign is the whole point, so it is kept. */
export function formatResistance(value: number): string {
  return `${value > 0 ? '+' : ''}${value}%`;
}

/**
 * How many fraction digits a drop percent keeps. The source is an integer over 1,000, so three is
 * exact — and the default two would round the rarest tail of the table down to a flat `0%`.
 */
const DROP_PERCENT_DIGITS = 3;

/**
 * The API's `dropPercent`, printed. The division that produced it happened on the back end, and it
 * stays there: the denominator is derived from the seeded data rather than stated by the game, and
 * the web is not where that call gets made (non-negotiable 9).
 */
export function formatDropPercent(dropPercent: number): string {
  return `${formatDecimal(dropPercent, DROP_PERCENT_DIGITS)}%`;
}
