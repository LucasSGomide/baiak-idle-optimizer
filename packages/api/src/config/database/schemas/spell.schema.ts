import { bigint, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { elementEnum, vocationEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * Spells are not in the bundle extraction yet (roadmap 02 blocker), so everything but the natural
 * key is nullable. The table exists now so the schema is complete and `cast_event.words` has
 * something to join against once the data lands.
 */
export const spell = pgTable(
  'spell',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    name: text('name'),
    // The incantation as it appears in `fx.cd`, e.g. `exori dir san`.
    words: text('words'),
    vocs: vocationEnum('vocs').array(),
    element: elementEnum('element'),
    level: integer('level'),
    manaCost: integer('mana_cost'),
    cooldownMs: integer('cooldown_ms'),
    groupCooldownMs: integer('group_cooldown_ms'),
    groupName: text('group_name'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('spell_game_key_key').on(table.gameKey)],
);
