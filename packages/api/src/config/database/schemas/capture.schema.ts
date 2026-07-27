import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { character, characterSnapshot } from './character.schema';
import {
  combatEventKindEnum,
  heterogeneityReasonEnum,
  elementEnum,
  memberResolutionEnum,
  spellGroupEnum,
  yieldKindEnum,
} from './enums.schema';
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
    /**
     * True when the party's build did not hold still for the whole capture. **Flag, do not split**
     * (roadmap 04 blocker, resolved): the capture stays one row and the changing event's timestamp
     * is recorded, so a query can window or exclude it. Splitting was rejected because it fractures
     * wave boundaries that straddle the event for no analytical gain.
     */
    isHeterogeneous: boolean('is_heterogeneous').notNull().default(false),
    heterogeneityReason: heterogeneityReasonEnum('heterogeneity_reason'),
    /** When the state changed — the levelup instant, or the end of the window for a build change. */
    heterogeneousAt: timestamp('heterogeneous_at', { withTimezone: true }),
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
    // The source field is `group`, which is a reserved SQL word — stored as `group_name`. Null when
    // the game reports a group outside the enum, so a new group never fails a load.
    groupName: spellGroupEnum('group_name'),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [index('cast_event_wave_idx').on(table.waveId)],
);

/**
 * From `fx.atk` — `{memberId, cd}`, the *measured* auto-attack interval, e.g. 1606.425702811245 ms.
 * Stored as double precision: truncating to an integer would throw away the sub-millisecond
 * variation that makes the measurement worth taking.
 */
export const attackTick = pgTable(
  'attack_tick',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    waveId: bigint('wave_id', { mode: 'number' })
      .notNull()
      .references(() => wave.id, { onDelete: 'cascade' }),
    characterId: bigint('character_id', { mode: 'number' }).references(() => character.id),
    intervalMs: doublePrecision('interval_ms').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [index('attack_tick_wave_idx').on(table.waveId)],
);

/**
 * From `fx.xp` and `fx.gold`. These frames carry only a screen position — no `memberId` — so the
 * yield belongs to the party, not to a character, and `character_id` stays null. It exists for the
 * day the game starts attributing them.
 */
export const yieldEvent = pgTable(
  'yield_event',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    waveId: bigint('wave_id', { mode: 'number' })
      .notNull()
      .references(() => wave.id, { onDelete: 'cascade' }),
    characterId: bigint('character_id', { mode: 'number' }).references(() => character.id),
    kind: yieldKindEnum('kind').notNull(),
    amount: integer('amount').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [index('yield_event_wave_idx').on(table.waveId)],
);

/**
 * From `fx.levelup` — `{memberId}`. The new level comes from the `log` frame co-timed with it
 * ("{name} subiu para level {level}"), which is also one of the three signals that resolves the
 * roster; it stays null when that frame is missing.
 */
export const levelupEvent = pgTable(
  'levelup_event',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    waveId: bigint('wave_id', { mode: 'number' })
      .notNull()
      .references(() => wave.id, { onDelete: 'cascade' }),
    characterId: bigint('character_id', { mode: 'number' }).references(() => character.id),
    level: integer('level'),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (table) => [index('levelup_event_wave_idx').on(table.waveId)],
);

/**
 * The party roster derived from a capture, mapping the game's `memberId`/`slot` index onto a
 * character.
 *
 * It is per-capture rather than global because **the capture file never declares its roster and the
 * party order can change between runs** — so the mapping is re-derived from every file (roadmap 04
 * blocker, resolved). `resolved_by` and `vote_count` record which signal produced the mapping and
 * how strong it was; a member no signal resolved simply has no row here, and its `fx` rows keep a
 * null `character_id` rather than a guess.
 */
export const captureMember = pgTable(
  'capture_member',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    captureId: bigint('capture_id', { mode: 'number' })
      .notNull()
      .references(() => capture.id, { onDelete: 'cascade' }),
    memberId: integer('member_id').notNull(),
    characterId: bigint('character_id', { mode: 'number' })
      .notNull()
      .references(() => character.id),
    resolvedBy: memberResolutionEnum('resolved_by').notNull(),
    voteCount: integer('vote_count').notNull(),
  },
  (table) => [unique('capture_member_capture_member_key').on(table.captureId, table.memberId)],
);
