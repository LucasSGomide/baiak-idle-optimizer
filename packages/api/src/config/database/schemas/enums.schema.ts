import { pgEnum } from 'drizzle-orm/pg-core';

/**
 * The six enums crossing the API boundary. Each is declared **once** here and reused by every table
 * and every DTO — the Postgres type name is the shared `enumName` gotcha #2 requires, so the
 * generated Orval client gets one type per enum instead of one per usage site.
 */

export const VOCATION_VALUES = ['knight', 'paladin', 'sorcerer', 'druid', 'monk'] as const;

export const ELEMENT_VALUES = [
  'physical',
  'energy',
  'earth',
  'fire',
  'ice',
  'holy',
  'death',
] as const;

export const EQUIP_SLOT_VALUES = [
  'weapon',
  'ammo',
  'shield',
  'helmet',
  'armor',
  'legs',
  'boots',
  'amulet',
  'ring',
  'trinket',
] as const;

export const COMBAT_EVENT_KIND_VALUES = [
  'dealt',
  'taken',
  'healOther',
  'healSelf',
  'potion',
] as const;

// wiki/01-tiers-raridade.md — tier 0..5, and the number of rolled attributes equals the tier.
export const TIER_VALUES = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythical',
] as const;

export const IMBUEMENT_TIER_VALUES = ['basic', 'intricate', 'powerful'] as const;

export const vocationEnum = pgEnum('Vocation', VOCATION_VALUES);
export const elementEnum = pgEnum('Element', ELEMENT_VALUES);
export const equipSlotEnum = pgEnum('EquipSlot', EQUIP_SLOT_VALUES);
export const combatEventKindEnum = pgEnum('CombatEventKind', COMBAT_EVENT_KIND_VALUES);
export const tierEnum = pgEnum('Tier', TIER_VALUES);
export const imbuementTierEnum = pgEnum('ImbuementTier', IMBUEMENT_TIER_VALUES);
