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

import { vocationEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * ~400 nodes across the five vocations. `nodes.json` keys vocations `K P S D M`; that mapping onto
 * the `Vocation` enum happens at ingest, never in the schema.
 *
 * `requires` holds sibling node game keys rather than FKs: a tree is loaded as one batch and a
 * self-referencing FK would force a two-pass insert for no query benefit.
 */
export const talentNode = pgTable(
  'talent_node',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    vocation: vocationEnum('vocation').notNull(),
    name: text('name').notNull(),
    tier: integer('tier').notNull(),
    col: integer('col').notNull(),
    kind: text('kind').notNull(),
    cost: integer('cost').notNull(),
    maxRank: integer('max_rank').notNull(),
    requires: text('requires').array().notNull().default([]),
    description: text('description'),
    special: jsonb('special'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('talent_node_game_key_key').on(table.gameKey)],
);

/**
 * One row per `per_rank` entry. `is_per_rank` records whether the value multiplies by rank (smalls)
 * or applies once (notables) — the flattening service in roadmap 03 reads exactly this.
 */
export const talentNodeEffect = pgTable(
  'talent_node_effect',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    nodeId: bigint('node_id', { mode: 'number' })
      .notNull()
      .references(() => talentNode.id, { onDelete: 'cascade' }),
    effectKey: text('effect_key').notNull(),
    value: doublePrecision('value').notNull(),
    isPerRank: boolean('is_per_rank').notNull().default(true),
  },
  (table) => [unique('talent_node_effect_node_key_key').on(table.nodeId, table.effectKey)],
);
