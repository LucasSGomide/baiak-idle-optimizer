import { BadRequestException } from '@nestjs/common';

/**
 * Domain twin of the `EquipSlot` Postgres enum — values must stay identical (gotcha #3 keeps the
 * declarations separate); shared `enumName` is `'EquipSlot'` (gotcha #2).
 */
export enum EquipSlot {
  WEAPON = 'weapon',
  AMMO = 'ammo',
  SHIELD = 'shield',
  HELMET = 'helmet',
  ARMOR = 'armor',
  LEGS = 'legs',
  BOOTS = 'boots',
  AMULET = 'amulet',
  RING = 'ring',
  TRINKET = 'trinket',
}

export function equipSlotFromGameValue(value: string): EquipSlot {
  const slot = (Object.values(EquipSlot) as string[]).find((member) => member === value);

  if (slot === undefined) {
    throw new BadRequestException(`Unknown equipment slot "${value}"`);
  }

  return slot as EquipSlot;
}
