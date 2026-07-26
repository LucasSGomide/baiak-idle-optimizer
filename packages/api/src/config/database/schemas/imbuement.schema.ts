import {
  bigint,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { imbuementTierEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * One row per imbuement **and tier** — the three tiers of `critical hit` carry different values, so
 * the natural key encodes both (`critical hit:powerful`) and stays a single unique constraint.
 *
 * Effect values are not in the bundle extraction yet (roadmap 02 blocker); the table exists so the
 * schema is complete.
 */
export const imbuement = pgTable(
  'imbuement',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    name: text('name').notNull(),
    // The category an item's `imb.cats` lists, e.g. `critical hit`, `skillboost axe`.
    category: text('category'),
    tier: imbuementTierEnum('tier').notNull(),
    effectKey: text('effect_key'),
    value: doublePrecision('value'),
    goldCost: integer('gold_cost'),
    durationMs: integer('duration_ms'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('imbuement_game_key_key').on(table.gameKey)],
);
