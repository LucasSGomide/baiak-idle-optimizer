import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { elementEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * Reference data, upserted by `game_key` (`glooth_bandit`). The surrogate `bigint` PK keeps a later
 * multi-account migration additive; the natural key is a unique constraint, never the PK.
 *
 * `first_seen_snapshot_id` / `last_seen_snapshot_id` make a monster that disappeared from the game
 * detectable without versioning the table.
 */
export const monster = pgTable(
  'monster',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    name: text('name').notNull(),
    hp: integer('hp').notNull(),
    exp: integer('exp').notNull(),
    armor: integer('armor'),
    speed: integer('speed'),
    size: integer('size'),
    dmgMin: integer('dmg_min'),
    dmgMax: integer('dmg_max'),
    ranged: boolean('ranged'),
    missile: text('missile'),
    hitEffect: text('hit_effect'),
    lookType: integer('look_type'),
    lookTypeEx: integer('look_type_ex'),
    color: text('color'),
    outfit: jsonb('outfit'),
    abilities: jsonb('abilities'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('monster_game_key_key').on(table.gameKey),
    index('monster_name_idx').on(table.name),
  ],
);

/** One row per element — the seven-value set is closed, so a monster has exactly seven rows. */
export const monsterResist = pgTable(
  'monster_resist',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    monsterId: bigint('monster_id', { mode: 'number' })
      .notNull()
      .references(() => monster.id, { onDelete: 'cascade' }),
    element: elementEnum('element').notNull(),
    value: integer('value').notNull(),
  },
  (table) => [unique('monster_resist_monster_element_key').on(table.monsterId, table.element)],
);

/**
 * `item_key` is the item's natural game key, deliberately **not** an FK: the `item` table lands in a
 * sibling slice and neither may block the other. Roadmap 02 resolves the reference at ingest time.
 *
 * A monster can list the same item more than once (62 such entries in `data/monsters.json`), so the
 * upsert key is the entry's position in the source list, not the item name.
 */
export const monsterLoot = pgTable(
  'monster_loot',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    monsterId: bigint('monster_id', { mode: 'number' })
      .notNull()
      .references(() => monster.id, { onDelete: 'cascade' }),
    entryIndex: integer('entry_index').notNull(),
    itemKey: text('item_key').notNull(),
    chance: integer('chance').notNull(),
    maxAmount: integer('max_amount'),
  },
  (table) => [
    unique('monster_loot_monster_entry_key').on(table.monsterId, table.entryIndex),
    index('monster_loot_item_key_idx').on(table.itemKey),
  ],
);
