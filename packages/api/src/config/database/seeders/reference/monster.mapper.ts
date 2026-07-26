import { ELEMENT_VALUES } from '../../schemas/enums.schema';
import type { SourceMonster, SourceResistConflict } from '../reference-source.loader';

/**
 * Turns a parsed `data/monsters.json` entry into the plain values the seeder inserts.
 *
 * The mapper imports no table schema (gotcha #3) — it is pure, and unit-tested without a database.
 * `ELEMENT_VALUES` is the one exception and is not a table: the shared enum vocabulary is declared
 * exactly once in `enums.schema.ts` on purpose (gotcha #2), and re-declaring it here would be the
 * duplication that gotcha exists to prevent.
 */

export type Element = (typeof ELEMENT_VALUES)[number];

export interface MonsterResistValues {
  element: Element;
  value: number;
}

export interface MonsterLootValues {
  /** The entry's position in the source `loot` array — 62 entries repeat an item within a monster. */
  entryIndex: number;
  itemKey: string;
  chance: number;
  maxAmount: number | null;
}

export interface MonsterValues {
  gameKey: string;
  name: string;
  hp: number;
  exp: number;
  armor: number | null;
  speed: number | null;
  size: number | null;
  dmgMin: number | null;
  dmgMax: number | null;
  ranged: boolean | null;
  missile: string | null;
  hitEffect: string | null;
  lookType: number | null;
  lookTypeEx: number | null;
  color: string | null;
  outfit: unknown;
  abilities: unknown;
  resists: MonsterResistValues[];
  loot: MonsterLootValues[];
}

function orNull<T>(value: T | undefined): T | null {
  return value ?? null;
}

/** The schema stores these as text; the source gives numeric client ids. */
function asText(value: number | undefined): string | null {
  return value === undefined ? null : String(value);
}

/**
 * The seven-element set is closed, so every monster gets exactly seven rows. An element absent from
 * the merged `resist` object is written as `0` — that is what an absent key means in the client.
 */
export function toResistValues(source: SourceMonster): MonsterResistValues[] {
  return ELEMENT_VALUES.map((element) => ({ element, value: source.resist?.[element] ?? 0 }));
}

export function toLootValues(source: SourceMonster): MonsterLootValues[] {
  return (source.loot ?? []).map((entry, entryIndex) => ({
    entryIndex,
    itemKey: entry.name,
    chance: entry.chance,
    maxAmount: orNull(entry.max),
  }));
}

export function toMonsterValues(gameKey: string, source: SourceMonster): MonsterValues {
  const [dmgMin, dmgMax] = source.dmg ?? [];

  return {
    gameKey,
    name: source.name,
    hp: source.hp,
    exp: source.exp,
    armor: orNull(source.armor),
    speed: orNull(source.speed),
    size: orNull(source.size),
    dmgMin: orNull(dmgMin),
    dmgMax: orNull(dmgMax),
    ranged: orNull(source.ranged),
    missile: asText(source.missile),
    hitEffect: asText(source.hitEffect),
    lookType: orNull(source.lookType),
    lookTypeEx: orNull(source.lookTypeEx),
    color: orNull(source.color),
    outfit: source.outfit ?? null,
    abilities: source.abilities ?? null,
    resists: toResistValues(source),
    loot: toLootValues(source),
  };
}

export interface ResistConflictValues {
  monsterKey: string;
  element: Element;
  baseValue: number;
}

function isElement(value: string): value is Element {
  return (ELEMENT_VALUES as readonly string[]).includes(value);
}

/** One row per element the `OVERRIDE` merge dropped, flattened out of the conflict list. */
export function toResistConflictValues(conflicts: SourceResistConflict[]): ResistConflictValues[] {
  return conflicts.flatMap((conflict) =>
    Object.entries(conflict.dropped_from_base)
      .filter(([element]) => isElement(element))
      .map(([element, baseValue]) => ({
        monsterKey: conflict.monster,
        element: element as Element,
        baseValue,
      })),
  );
}
