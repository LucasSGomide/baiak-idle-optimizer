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

/**
 * A filter option as the screen writes it: `knight` reads `Knight`, `sword` reads `Sword`.
 *
 * Sentence case, per design.md rule 35 — the game's own lowercase keys are what the URL and the API
 * carry, and nothing here changes them. This is the display side only.
 */
export function filterOptionLabel(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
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

/**
 * An item attribute key into the game's own words, and its number into the right unit.
 *
 * **Presentation, not a rule.** The API ships `item_attr` rows as the dotted paths the source blocks
 * use (`absorb.earth`, `skills.magic`), because that is what they are called there. Naming them for
 * a human, and knowing that absorption is a percentage while a skill is flat points, is formatting.
 *
 * The wording is the game's: "Protect Fire" matches the attribute tables in
 * `docs/knowledge-base/wiki/01-tiers-raridade.md`, and the skill names come from
 * `docs/knowledge-base/wiki/04-vocacoes.md`. The planner labels absorption the same way — the two
 * screens should not disagree about what a thing is called.
 *
 * The key set is closed: 19 keys across four namespaces, all of them seeded. An unmapped key falls
 * back to itself with no unit, which says "this table has a gap" instead of guessing at meaning.
 */

interface AttrFormat {
  label: string;
  isPercent: boolean;
}

const PERCENT = (label: string): AttrFormat => ({ label, isPercent: true });
const FLAT = (label: string): AttrFormat => ({ label, isPercent: false });

const ELEMENT_LABEL: Readonly<Record<string, string>> = {
  physical: 'Physical',
  energy: 'Energy',
  earth: 'Earth',
  fire: 'Fire',
  ice: 'Ice',
  holy: 'Holy',
  death: 'Death',
};

const ABSORB_ENTRIES: Record<string, AttrFormat> = Object.fromEntries(
  Object.entries(ELEMENT_LABEL).map(([element, label]) => [
    `absorb.${element}`,
    PERCENT(`Protect ${label}`),
  ]),
);

const ATTR_FORMATS: Readonly<Record<string, AttrFormat>> = {
  ...ABSORB_ENTRIES,

  // Skills are levels, not proportions — `skills.magic: 3` is three magic levels.
  'skills.magic': FLAT('Magic Level'),
  'skills.melee': FLAT('Melee'),
  'skills.distance': FLAT('Distance'),
  'skills.fist': FLAT('Fist'),
  'skills.shielding': FLAT('Shielding'),

  'bonus.critChance': PERCENT('Crit Chance'),
  'bonus.critDmg': PERCENT('Crit Damage'),
  'bonus.lifeLeech': PERCENT('Life Leech'),
  'bonus.manaLeech': PERCENT('Mana Leech'),
  'bonus.hpRegenPct': PERCENT('HP Regen'),
  'bonus.mpRegenPct': PERCENT('MP Regen'),

  // Flat damage the weapon adds in its bonded element, not a share of anything.
  'element.atk': FLAT('Elemental Attack'),
};

export function itemAttrLabel(attrKey: string): string {
  return ATTR_FORMATS[attrKey]?.label ?? attrKey;
}

/**
 * The signed value with its unit. The sign is kept on purpose: `absorb.holy` reaches -50 and
 * `skills.shielding` -10, and a vulnerability read as a resistance is the wrong way round.
 */
export function formatItemAttrValue(attrKey: string, value: number): string {
  const unit = ATTR_FORMATS[attrKey]?.isPercent === true ? '%' : '';

  return `${value > 0 ? '+' : ''}${formatDecimal(value)}${unit}`;
}
