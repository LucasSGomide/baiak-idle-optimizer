import { bigint, jsonb, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

/**
 * Provenance for every reference row. Reference tables are upserted by natural game key; only this
 * table accumulates, so "when was this fact true" is always answerable.
 *
 * `monster_mult` and `active_events` hold `adminConfig.monsterMult` / `adminConfig.events` from the
 * server config **verbatim** — no reshaping, so a later interpretation change is not a data loss.
 */
export const gameSnapshot = pgTable(
  'game_snapshot',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    bundleUrl: text('bundle_url').notNull(),
    sha256: text('sha256').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull(),
    monsterMult: jsonb('monster_mult').notNull(),
    activeEvents: jsonb('active_events').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('game_snapshot_sha256_key').on(table.sha256)],
);
