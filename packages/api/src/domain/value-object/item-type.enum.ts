import { EquipSlot } from './equip-slot.enum';
import { Vocation } from './vocation.enum';

/**
 * What a boss-loot item **is**, in the words a filter uses — the six weapon skills, the eight
 * equipment slots worth filtering on, and everything that is not equipment at all.
 *
 * Exposed-only (shared `enumName` is `'ItemType'`, gotcha #2): no Postgres enum and no migration.
 * The catalog stores `slot`, `wt` and `vocs`; this is what those three add up to, and the sum is a
 * rule, which is why the API states it rather than `boss-filter.util.ts` deriving it
 * (non-negotiable 9).
 *
 * **`rod` is inferred, not stated.** The catalog has no rod weapon type — `falcon rod` and
 * `snakebite rod` are both `wt=wand, vocs={druid}`. The split below is this repo's rule, and a game
 * deploy that gave a druid a genuine wand would misfile it.
 */
export enum ItemType {
  SWORD = 'sword',
  AXE = 'axe',
  CLUB = 'club',
  DISTANCE = 'distance',
  FIST = 'fist',
  WAND = 'wand',
  ROD = 'rod',
  SHIELD = 'shield',
  HELMET = 'helmet',
  ARMOR = 'armor',
  LEGS = 'legs',
  BOOTS = 'boots',
  AMULET = 'amulet',
  RING = 'ring',
  AMMO = 'ammo',
  /**
   * Not equipment. A negative definition — `slot is null` — which today is 330 of the 754 boss-loot
   * keys and lumps `crystal coin` in with `dream warden mask`. A future non-equipment item that
   * carried a slot would silently leave the bucket.
   */
  SELLABLE = 'sellable',
}

/** The five `wt` values that mean exactly one thing. `wand` is the sixth and splits on `vocs`. */
const TYPE_BY_WEAPON_TYPE: Readonly<Record<string, ItemType>> = {
  sword: ItemType.SWORD,
  axe: ItemType.AXE,
  club: ItemType.CLUB,
  distance: ItemType.DISTANCE,
  fist: ItemType.FIST,
};

/**
 * The slots that name a type of their own. `weapon` is absent because `wt` says what a weapon is,
 * and `trinket` because no boss drops one — both fall through to {@link ItemType.SELLABLE}.
 */
const TYPE_BY_SLOT: Readonly<Partial<Record<EquipSlot, ItemType>>> = {
  [EquipSlot.SHIELD]: ItemType.SHIELD,
  [EquipSlot.HELMET]: ItemType.HELMET,
  [EquipSlot.ARMOR]: ItemType.ARMOR,
  [EquipSlot.LEGS]: ItemType.LEGS,
  [EquipSlot.BOOTS]: ItemType.BOOTS,
  [EquipSlot.AMULET]: ItemType.AMULET,
  [EquipSlot.RING]: ItemType.RING,
  [EquipSlot.AMMO]: ItemType.AMMO,
};

/** Only the two casting vocations tell a wand from a rod; the others say nothing either way. */
function castingTypes(vocs: readonly Vocation[] | null): ItemType[] {
  const wand = vocs === null || vocs.includes(Vocation.SORCERER);
  const rod = vocs === null || vocs.includes(Vocation.DRUID);

  // Null `vocs` means *any* vocation, and a `wt=wand` restricted to neither caster says nothing we
  // can act on — both answers keep the item reachable rather than hiding it behind an empty array.
  if (!wand && !rod) return [ItemType.WAND, ItemType.ROD];

  return [...(wand ? [ItemType.WAND] : []), ...(rod ? [ItemType.ROD] : [])];
}

/**
 * What the item is, as a list — `wt=wand` with `vocs={sorcerer,druid}` is genuinely both a wand and
 * a rod, and 3 of the 754 boss-loot items are exactly that. Everything else resolves to one.
 *
 * **Never empty.** A type nothing maps to is a type no filter can reach, so an unknown `wt` falls
 * back to the slot and an unmapped slot falls back to `sellable` rather than to nothing.
 */
export function itemTypesFor(item: {
  slot: EquipSlot | null;
  wt: string | null;
  vocs: readonly Vocation[] | null;
}): ItemType[] {
  if (item.wt === 'wand') return castingTypes(item.vocs);

  const weaponType = item.wt === null ? undefined : TYPE_BY_WEAPON_TYPE[item.wt];

  if (weaponType !== undefined) return [weaponType];
  if (item.slot === null) return [ItemType.SELLABLE];

  return [TYPE_BY_SLOT[item.slot] ?? ItemType.SELLABLE];
}
