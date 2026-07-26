import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { elementEnum, equipSlotEnum, tierEnum, vocationEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * The full catalog shape roadmap 02 extracts from the bundle — scalar where the source is scalar,
 * `jsonb` where it is nested. Upserted by `game_key` (the item's display name, e.g.
 * `falcon battleaxe`); the surrogate `bigint` PK keeps a later multi-account migration additive.
 *
 * `tier` is the rarity a catalog entry is fixed at when the game defines one; rolled per-instance
 * rarity belongs to a character's equipment row, not here — hence nullable.
 */
export const item = pgTable(
  'item',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    abbr: text('abbr'),
    color: text('color'),
    value: integer('value'),
    goldCost: integer('gold_cost'),
    slot: equipSlotEnum('slot'),
    tier: tierEnum('tier'),
    vocs: vocationEnum('vocs').array(),
    level: integer('level'),
    atk: integer('atk'),
    def: integer('def'),
    wt: text('wt'),
    twoHanded: boolean('two_handed'),
    range: integer('range'),
    ammoType: text('ammo_type'),
    quiver: boolean('quiver'),
    stackable: boolean('stackable'),
    charges: integer('charges'),
    durationSec: integer('duration_sec'),
    breakChance: doublePrecision('break_chance'),
    hitChance: doublePrecision('hit_chance'),
    maxHitChance: doublePrecision('max_hit_chance'),
    manaShot: integer('mana_shot'),
    moveSpeed: integer('move_speed'),
    reflect: doublePrecision('reflect'),
    cleave: doublePrecision('cleave'),
    // Fractional in the source — `hellforged axe` carries `chain: 0.9`.
    chain: doublePrecision('chain'),
    area: integer('area'),
    missile: integer('missile'),
    hitEffect: integer('hit_effect'),
    wandMin: integer('wand_min'),
    wandMax: integer('wand_max'),
    perfectShotDmg: doublePrecision('perfect_shot_dmg'),
    perfectShotRange: integer('perfect_shot_range'),
    hpRegen: doublePrecision('hp_regen'),
    mpRegen: doublePrecision('mp_regen'),
    manaShield: boolean('mana_shield'),
    mShieldFlat: doublePrecision('m_shield_flat'),
    mShieldPct: doublePrecision('m_shield_pct'),
    elementalBond: elementEnum('elemental_bond'),
    imbSlots: integer('imb_slots'),
    imbCats: text('imb_cats').array(),
    absorb: jsonb('absorb'),
    skills: jsonb('skills'),
    bonus: jsonb('bonus'),
    element: jsonb('element'),
    augments: jsonb('augments'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('item_game_key_key').on(table.gameKey)],
);

/**
 * The item's nested stat blocks flattened into queryable rows — `absorb.energy`, `skills.melee`,
 * `bonus.critChance`. The jsonb columns above stay as the verbatim source; these rows are what a
 * stat query joins against.
 */
export const itemAttr = pgTable(
  'item_attr',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    itemId: bigint('item_id', { mode: 'number' })
      .notNull()
      .references(() => item.id, { onDelete: 'cascade' }),
    // `absorb.energy`, `skills.melee`, `bonus.lifeLeech` — the dotted path in the source block.
    attrKey: text('attr_key').notNull(),
    value: doublePrecision('value').notNull(),
  },
  (table) => [unique('item_attr_item_key_key').on(table.itemId, table.attrKey)],
);
