import { bigint, integer, pgTable, timestamp, unique } from 'drizzle-orm/pg-core';

import { vocationEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * The per-level HP and mana gains, upserted on the vocation itself — a small, closed,
 * hand-maintained set with no extracted source yet (`docs/knowledge-base/wiki/04-vocacoes.md` is the record).
 *
 * The `Vocation` enum is declared once in `enums.schema.ts` and reused here; a second declaration
 * would give the generated client two types for one concept (gotcha #2).
 */
export const vocation = pgTable(
  'vocation',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    vocation: vocationEnum('vocation').notNull(),
    hpPerLevel: integer('hp_per_level').notNull(),
    manaPerLevel: integer('mana_per_level').notNull(),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('vocation_vocation_key').on(table.vocation)],
);
