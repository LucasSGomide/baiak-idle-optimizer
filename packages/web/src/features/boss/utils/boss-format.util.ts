import { formatDecimal } from '@/shared/lib/number.util';

import type { Boss, Rarity } from '../types/boss.type';

/**
 * Display formatting only (non-negotiable 9). Nothing here derives a figure — effective HP was
 * multiplied by the API, the loot arrived already ordered, and `null` renders as an em dash so
 * "unknown" can never be read as zero.
 */

export const UNKNOWN = '—';

/** How many drops a collapsed card shows. Loot runs to 65 entries on the worst boss. */
export const RAREST_DROP_COUNT = 4;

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
 * The raw source figure, lower being rarer. It is not turned into a percentage: the denominator
 * the game divides by is not documented anywhere in `docs/knowledge-base/wiki/`, and inventing one would print a
 * number the API never claimed (non-negotiable 9).
 */
export function formatChance(chance: number): string {
  return formatDecimal(chance);
}
