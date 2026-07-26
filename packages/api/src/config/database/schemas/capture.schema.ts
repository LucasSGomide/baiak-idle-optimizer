import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { character, characterSnapshot } from './character.schema';
import { combatEventKindEnum, elementEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';
import { hunt } from './hunt.schema';
import { monster } from './monster.schema';

/**
 * One NDJSON capture file. The file sha256 is unique, so loading the same file twice is rejected
 * rather than silently duplicated. Start and end snapshots detect mid-capture level-ups and
 * imbuement expiries.
 */
export const capture = pgTable(
  'capture',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    fileSha256: text('file_sha256').notNull(),
    filePath: text('file_path').notNull(),
    userscriptVersion: text('userscript_version'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    huntId: bigint('hunt_id', { mode: 'number' }).references(() => hunt.id),
    gameSnapshotId: bigint('game_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    startSnapshotId: bigint('start_snapshot_id', { mode: 'number' }).references(
      () => characterSnapshot.id,
    ),
    endSnapshotId: bigint('end_snapshot_id', { mode: 'number' }).references(
      () => characterSnapshot.id,
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('capture_file_sha256_key').on(table.fileSha256)],
);

/** ~500 waves per two-hour capture. `is_boss` marks wave 10 of 10, the stage boss. */
export const wave = pgTable(
  'wave',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    captureId: bigint('capture_id', { mode: 'number' })
      .notNull()
      .references(() => capture.id, { onDelete: 'cascade' }),
    cycle: integer('cycle').notNull(),
    waveNo: integer('wave_no').notNull(),
    isBoss: boolean('is_boss').notNull().default(false),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
  },
  (table) => [unique('wave_capture_cycle_no_key').on(table.captureId, table.cycle, table.waveNo)],
);

/**
 * The highest-volume table — ~28k rows per hour of play. Every analytics query slices by wave, so
 * `wave_id` is indexed; `character_id` is nullable only because a source line can genuinely fail to
 * resolve an actor.
 *
 * `foe_name` (the display name) and `monster_id` (the resolved FK) are both kept: resolution fails
 * on boss variants, which append ` Boss` and have no monster row.
 */
export const combatEvent = pgTable(
  'combat_event',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    waveId: bigint('wave_id', { mode: 'number' })
      .notNull()
      .references(() => wave.id, { onDelete: 'cascade' }),
    characterId: bigint('character_id', { mode: 'number' }).references(() => character.id),
    kind: combatEventKindEnum('kind').notNull(),
    foeName: text('foe_name'),
    monsterId: bigint('monster_id', { mode: 'number' }).references(() => monster.id),
    element: elementEnum('element'),
    amount: integer('amount'),
    hp: integer('hp'),
    mana: integer('mana'),
    crit: boolean('crit').notNull().default(false),
    fatal: boolean('fatal').notNull().default(false),
    killed: boolean('killed').notNull().default(false),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('combat_event_wave_idx').on(table.waveId),
    index('combat_event_wave_character_kind_idx').on(table.waveId, table.characterId, table.kind),
  ],
);

/** From `fx.cd` — `{slot, words, cd, group, gcd}`. */
export const castEvent = pgTable(
  'cast_event',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    waveId: bigint('wave_id', { mode: 'number' })
      .notNull()
      .references(() => wave.id, { onDelete: 'cascade' }),
    characterId: bigint('character_id', { mode: 'number' }).references(() => character.id),
    words: text('words').notNull(),
    cdMs: integer('cd_ms'),
    gcdMs: integer('gcd_ms'),
    // The source field is `group`, which is a reserved SQL word — stored as `group_name`.
    groupName: text('group_name'),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [index('cast_event_wave_idx').on(table.waveId)],
);
