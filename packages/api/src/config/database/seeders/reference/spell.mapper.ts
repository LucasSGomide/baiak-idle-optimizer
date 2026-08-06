import type {
  SPELL_ELEMENT_VALUES,
  SPELL_GROUP_VALUES,
  VOCATION_VALUES,
} from '../../schemas/enums.schema';
import type { SourceSpell } from '../reference-source.type';

/**
 * Turns a parsed `data/spells.json` entry into the plain values the seeder inserts. Pure, imports no
 * table schema (gotcha #3).
 *
 * Two of the columns are not in the source and are derived here, because a bundle row carries
 * neither an element nor a group.
 */

export type SpellVocation = (typeof VOCATION_VALUES)[number];
export type SpellElement = (typeof SPELL_ELEMENT_VALUES)[number];
export type SpellGroupName = (typeof SPELL_GROUP_VALUES)[number];

/**
 * Element comes from the **words**, by fragment match in a fixed order — the client pattern-matches,
 * it does not look up a table, so this mirrors its regex chain exactly (`docs/knowledge-base/wiki/07-magias.md`).
 *
 * The order is load-bearing and the `vis` word boundary is too. The trap worth knowing: `exori con`
 * and `exori gran con` (Ethereal Spear) contain no fragment at all, so they are **physical**, not
 * holy — a Paladin's kit is split across two elements.
 */
const ELEMENT_BY_FRAGMENT: readonly (readonly [RegExp, SpellElement])[] = [
  [/flam/, 'fire'],
  [/frigo/, 'ice'],
  [/\bvis\b/, 'energy'],
  [/tera/, 'earth'],
  [/mort/, 'death'],
  [/san/, 'holy'],
  [/exura/, 'healing'],
];

export function elementFromWords(words: string): SpellElement {
  return ELEMENT_BY_FRAGMENT.find(([fragment]) => fragment.test(words))?.[1] ?? 'physical';
}

/**
 * Group cooldowns are global, not per-spell: attack 2s, heal 1s, support 2s (`docs/knowledge-base/wiki/07-magias.md`).
 * The bundle's own reader derives the group from `type` the same way — `heal` is the only type that
 * leaves the attack group.
 *
 * `support` is in the enum because the game has the concept, but no row in today's bundle carries a
 * support-shaped `type`; the branch exists so a future one lands in the right group instead of
 * silently counting as an attack.
 */
const GROUP_BY_TYPE: Readonly<Record<string, SpellGroupName>> = {
  heal: 'heal',
  support: 'support',
};

const GROUP_COOLDOWN_MS: Readonly<Record<SpellGroupName, number>> = {
  attack: 2_000,
  heal: 1_000,
  support: 2_000,
};

export function groupFromType(type: string): SpellGroupName {
  return GROUP_BY_TYPE[type] ?? 'attack';
}

export function groupCooldownMs(group: SpellGroupName): number {
  return GROUP_COOLDOWN_MS[group];
}

export interface SpellValues {
  /** The incantation verbatim — the natural key `cast_event.words` joins on. */
  words: string;
  name: string;
  vocs: SpellVocation[];
  element: SpellElement;
  level: number;
  manaCost: number;
  cooldownMs: number;
  groupCooldownMs: number;
  groupName: SpellGroupName;
  /** Runes only; null on every learned spell. */
  goldCost: number | null;
}

export function toSpellValues(source: SourceSpell): SpellValues {
  const groupName = groupFromType(source.type);

  return {
    words: source.words,
    name: source.name,
    vocs: source.vocs as SpellVocation[],
    element: elementFromWords(source.words),
    level: source.level,
    manaCost: source.mana,
    cooldownMs: source.cd,
    groupCooldownMs: groupCooldownMs(groupName),
    groupName,
    goldCost: source.goldCost ?? null,
  };
}
