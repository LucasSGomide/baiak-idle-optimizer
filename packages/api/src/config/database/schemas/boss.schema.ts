import { bigint, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { bossRarityEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';
import { monster } from './monster.schema';

/**
 * The 96 standalone bosses of `data/bosses.json`, upserted by `game_key` (`oberon`). These are not
 * the stage bosses `hunt.boss_monster_id` points at — the two sets do not overlap, and each of the
 * 96 ships its own `monsters.json` entry, which is where its HP, resists and loot already live.
 *
 * The source carries no name of its own that `monster.name` does not already state, so the boss row
 * is `min_level`, `rarity` and the summon list and nothing else.
 */
export const boss = pgTable(
  'boss',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    gameKey: text('game_key').notNull(),
    // The monster the boss *is*. Deleting it would leave a boss with no HP, resists or loot.
    monsterId: bigint('monster_id', { mode: 'number' })
      .notNull()
      .references(() => monster.id, { onDelete: 'cascade' }),
    minLevel: integer('min_level').notNull(),
    rarity: bossRarityEnum('rarity').notNull(),
    /** How many summons the boss keeps alive at once — stated on the 3 that summon, null elsewhere. */
    summonCount: integer('summon_count'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('boss_game_key_key').on(table.gameKey)],
);

/**
 * `position` preserves the order of the source `summons` array. All 4 refs across the 3 summoning
 * bosses resolve to real monsters, so this is a genuine FK rather than a text key.
 */
export const bossSummon = pgTable(
  'boss_summon',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    bossId: bigint('boss_id', { mode: 'number' })
      .notNull()
      .references(() => boss.id, { onDelete: 'cascade' }),
    monsterId: bigint('monster_id', { mode: 'number' })
      .notNull()
      .references(() => monster.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
  },
  (table) => [
    unique('boss_summon_boss_monster_key').on(table.bossId, table.monsterId),
    unique('boss_summon_boss_position_key').on(table.bossId, table.position),
  ],
);
