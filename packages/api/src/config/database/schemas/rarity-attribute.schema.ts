import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { gameSnapshot } from './game-snapshot.schema';

/**
 * The 32 attributes a rarity roll can land, upserted on `game_id` — the game's own numeric id, so a
 * character snapshot's attribute ids join straight onto this table.
 *
 * `per_level` is the value one attribute level is worth; `is_pct` says whether that value is a
 * percentage or a flat amount. Both are hand-transcribed: there is no extracted source yet.
 */
export const rarityAttribute = pgTable(
  'rarity_attribute',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameId: integer('game_id').notNull(),
    name: text('name').notNull(),
    perLevel: doublePrecision('per_level').notNull(),
    isPct: boolean('is_pct').notNull(),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('rarity_attribute_game_id_key').on(table.gameId)],
);
