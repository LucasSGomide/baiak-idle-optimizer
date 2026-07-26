import {
  bigint,
  doublePrecision,
  index,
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
 * The first owned table. `game_id` is the character's id in the game, held as a **unique
 * constraint** rather than the PK so a later multi-account migration adds an account column beside
 * it instead of replacing the key.
 */
export const character = pgTable(
  'character',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameId: text('game_id').notNull(),
    name: text('name').notNull(),
    vocation: vocationEnum('vocation').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('character_game_id_key').on(table.gameId)],
);

/**
 * Accumulates — a snapshot is never upserted over, because the whole point is that past state
 * survives a respec. The `game_snapshot` FK is what lets a snapshot be judged against the server
 * state that was live when it was taken.
 *
 * `build_hash` covers the durable build; `volatile` holds exp/gold/stamina and imbuement `ms`, which
 * are deliberately outside the hash so repeat captures of an unchanged build dedupe.
 */
export const characterSnapshot = pgTable(
  'character_snapshot',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    characterId: bigint('character_id', { mode: 'number' })
      .notNull()
      .references(() => character.id, { onDelete: 'cascade' }),
    gameSnapshotId: bigint('game_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
    level: integer('level').notNull(),
    buildHash: text('build_hash').notNull(),
    skills: jsonb('skills'),
    volatile: jsonb('volatile'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('character_snapshot_character_captured_idx').on(table.characterId, table.capturedAt),
  ],
);

/**
 * Derived data: the flat stat vector a snapshot reduces to. `source` keeps a total explainable —
 * every row says which part of the build contributed it.
 */
export const snapshotStat = pgTable(
  'snapshot_stat',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    snapshotId: bigint('snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => characterSnapshot.id, { onDelete: 'cascade' }),
    statKey: text('stat_key').notNull(),
    value: doublePrecision('value').notNull(),
    // `talent | rarity_attr | imbuement | item_base` — roadmap 03 owns the vocabulary.
    source: text('source').notNull(),
  },
  (table) => [
    unique('snapshot_stat_snapshot_key_source_key').on(
      table.snapshotId,
      table.statKey,
      table.source,
    ),
  ],
);
