import { ELEMENT_VALUES, EQUIP_SLOT_VALUES, VOCATION_VALUES } from '../../schemas/enums.schema';
import type { SourceItem } from '../reference-source.loader';

/**
 * Turns a parsed `data/items.json` entry into the plain values the seeder inserts.
 *
 * The source shape is sparse — most entries carry a handful of keys — so everything absent stays
 * null, never a defaulted value. Pure, imports no table schema (gotcha #3); `enums.schema.ts` is
 * the shared enum vocabulary, not a table (gotcha #2).
 */

export type EquipSlot = (typeof EQUIP_SLOT_VALUES)[number];
export type ItemVocation = (typeof VOCATION_VALUES)[number];
export type ItemElement = (typeof ELEMENT_VALUES)[number];

export interface ItemAttrValues {
  /** The dotted path of the leaf in the source block — `absorb.energy`, `skills.melee`. */
  attrKey: string;
  value: number;
}

export interface ItemValues {
  gameKey: string;
  abbr: string | null;
  color: string | null;
  value: number | null;
  goldCost: number | null;
  slot: EquipSlot | null;
  vocs: ItemVocation[] | null;
  level: number | null;
  atk: number | null;
  def: number | null;
  wt: string | null;
  twoHanded: boolean | null;
  range: number | null;
  ammoType: string | null;
  quiver: boolean | null;
  stackable: boolean | null;
  charges: number | null;
  durationSec: number | null;
  breakChance: number | null;
  hitChance: number | null;
  maxHitChance: number | null;
  manaShot: number | null;
  moveSpeed: number | null;
  reflect: number | null;
  cleave: number | null;
  chain: number | null;
  area: number | null;
  missile: number | null;
  hitEffect: number | null;
  wandMin: number | null;
  wandMax: number | null;
  perfectShotDmg: number | null;
  perfectShotRange: number | null;
  hpRegen: number | null;
  mpRegen: number | null;
  manaShield: boolean | null;
  mShieldFlat: number | null;
  mShieldPct: number | null;
  elementalBond: ItemElement | null;
  imbSlots: number | null;
  imbCats: string[] | null;
  absorb: unknown;
  skills: unknown;
  bonus: unknown;
  element: unknown;
  augments: unknown;
  attrs: ItemAttrValues[];
}

function orNull<T>(value: T | undefined): T | null {
  return value ?? null;
}

function asEnum<T extends string>(values: readonly T[], value: string | undefined): T | null {
  if (value === undefined) return null;

  if (!(values as readonly string[]).includes(value)) {
    throw new Error(`"${value}" is not one of the declared enum values [${values.join(', ')}]`);
  }

  return value as T;
}

/** The stat blocks `item_attr` flattens; only numeric leaves are queryable values. */
const FLATTENED_BLOCKS = ['absorb', 'skills', 'bonus', 'element'] as const;

export function toItemAttrValues(source: SourceItem): ItemAttrValues[] {
  return FLATTENED_BLOCKS.flatMap((block) =>
    Object.entries(source[block] ?? {})
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number')
      .map(([leaf, value]) => ({ attrKey: `${block}.${leaf}`, value })),
  );
}

export function toItemValues(gameKey: string, source: SourceItem): ItemValues {
  return {
    gameKey,
    abbr: orNull(source.abbr),
    color: orNull(source.color),
    value: orNull(source.value),
    goldCost: orNull(source.goldCost),
    slot: asEnum(EQUIP_SLOT_VALUES, source.slot),
    vocs:
      source.vocs === undefined
        ? null
        : source.vocs.map((voc) => {
            const vocation = asEnum(VOCATION_VALUES, voc);

            if (vocation === null) throw new Error(`"${gameKey}" carries an empty vocation`);

            return vocation;
          }),
    level: orNull(source.level),
    atk: orNull(source.atk),
    def: orNull(source.def),
    wt: orNull(source.wt),
    twoHanded: orNull(source.twoHanded),
    range: orNull(source.range),
    ammoType: orNull(source.ammoType),
    quiver: orNull(source.quiver),
    stackable: orNull(source.stackable),
    charges: orNull(source.charges),
    durationSec: orNull(source.durationSec),
    breakChance: orNull(source.breakChance),
    hitChance: orNull(source.hitChance),
    maxHitChance: orNull(source.maxHitChance),
    manaShot: orNull(source.manaShot),
    moveSpeed: orNull(source.moveSpeed),
    reflect: orNull(source.reflect),
    cleave: orNull(source.cleave),
    chain: orNull(source.chain),
    area: orNull(source.area),
    missile: orNull(source.missile),
    hitEffect: orNull(source.hitEffect),
    wandMin: orNull(source.wandMin),
    wandMax: orNull(source.wandMax),
    perfectShotDmg: orNull(source.perfectShotDmg),
    perfectShotRange: orNull(source.perfectShotRange),
    hpRegen: orNull(source.hpRegen),
    mpRegen: orNull(source.mpRegen),
    manaShield: orNull(source.manaShield),
    mShieldFlat: orNull(source.mShieldFlat),
    mShieldPct: orNull(source.mShieldPct),
    elementalBond: asEnum(ELEMENT_VALUES, source.elementalBond),
    imbSlots: orNull(source.imb?.slots),
    imbCats: orNull(source.imb?.cats),
    absorb: source.absorb ?? null,
    skills: source.skills ?? null,
    bonus: source.bonus ?? null,
    element: source.element ?? null,
    augments: source.augments ?? null,
    attrs: toItemAttrValues(source),
  };
}
