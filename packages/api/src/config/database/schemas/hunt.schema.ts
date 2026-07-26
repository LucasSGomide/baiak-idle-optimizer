import { bigint, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { gameSnapshot } from './game-snapshot.schema';
import { monster } from './monster.schema';

/** Reference data, upserted by `game_key` (`troll-cave`). */
export const hunt = pgTable(
  'hunt',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    name: text('name').notNull(),
    minLevel: integer('min_level').notNull(),
    maxAlive: integer('max_alive'),
    spawnMs: integer('spawn_ms'),
    // The stage boss. A monster leaving the game must not delete the hunt it headlined.
    bossMonsterId: bigint('boss_monster_id', { mode: 'number' }).references(() => monster.id, {
      onDelete: 'set null',
    }),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('hunt_game_key_key').on(table.gameKey)],
);

/**
 * `position` preserves the order of the source `monsters` array, which `weights` is parallel to —
 * only one hunt carries explicit weights today, the rest spawn uniformly.
 */
export const huntMonster = pgTable(
  'hunt_monster',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    huntId: bigint('hunt_id', { mode: 'number' })
      .notNull()
      .references(() => hunt.id, { onDelete: 'cascade' }),
    monsterId: bigint('monster_id', { mode: 'number' })
      .notNull()
      .references(() => monster.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    weight: integer('weight'),
  },
  (table) => [
    unique('hunt_monster_hunt_monster_key').on(table.huntId, table.monsterId),
    unique('hunt_monster_hunt_position_key').on(table.huntId, table.position),
  ],
);
