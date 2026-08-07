import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { character, characterSnapshot } from './character.schema';
import {
  captureKindEnum,
  captureSegmentEnum,
  combatEventKindEnum,
  combatSourceKindEnum,
  heterogeneityReasonEnum,
  elementEnum,
  memberResolutionEnum,
  spellGroupEnum,
  yieldKindEnum,
} from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';
import { hunt } from './hunt.schema';
import { missileAbility } from './missile-ability.schema';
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
    /**
     * The operator's label for this run — "respec A", "before imbuement". A **label, never an
     * identity**: nothing groups, dedupes or joins on it, two captures may carry the same one, and
     * the natural key stays `file_sha256`. Hence no unique constraint and no index.
     */
    name: text('name'),
    filePath: text('file_path').notNull(),
    /**
     * Declared by the recorder from userscript 2.7.0, inferred from which `fx` subtypes appear for
     * everything older. Nullable because a capture too short to show any `fx` cannot be dated.
     */
    userscriptVersion: text('userscript_version'),
    /**
     * The `fx` subtypes the recorder discarded, as it reported them. **This is the column that says
     * what a capture is allowed to be missing** — without it, an absent subtype is ambiguous
     * between "the game never sent it" and "the recorder dropped it", and the version number only
     * disambiguates through a lookup table somebody has to keep correct forever. Null for every
     * capture recorded before 2.7.0, which is not the same as "dropped nothing".
     */
    recorderFxDrop: jsonb('recorder_fx_drop').$type<string[]>(),
    /**
     * What the file recorded, inferred at load and never asked of the operator. Defaults to `hunt`
     * so every capture written before roadmap 50 keeps the only kind that existed.
     */
    kind: captureKindEnum('kind').notNull().default('hunt'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    /**
     * Null on a `boss_run`, always. A standalone boss is fought outside every hunt, and the wave
     * announcements around the fight belong to the hunt the player returned to afterwards — reading
     * one off them attributed four boss runs to `Cobras` (roadmap 50).
     */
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

/**
 * ~500 waves per two-hour capture. `is_boss` marks wave 10 of 10, the stage boss.
 *
 * A `boss_run` capture also carries one row with `cycle = 0` and `wave_no = 0`: the synthetic phase
 * covering the fight, from the first frame to the kill. Announcements are 1-based, so the sentinel
 * cannot collide with one. **It is deliberately not `is_boss`** — that flag means "stage boss"
 * everywhere it is read, and setting it here would fold standalone bosses into every existing boss
 * average with no query changing (roadmap 50).
 */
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
  (table) => [
    unique('wave_capture_cycle_no_key').on(table.captureId, table.cycle, table.waveNo),
    // Boss waves are 15.7% of all combat events and are never folded into a trash average, so
    // every analytic query filters on this pair.
    index('wave_capture_boss_idx').on(table.captureId, table.isBoss),
  ],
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
    /**
     * Who was healed, for `healOther` only — the actor is `character_id`, the beneficiary is here.
     * Without it `healing_received` is not computable at all. Null when the entry names nobody in
     * the capture's roster: an unresolved name is counted, never guessed onto a party member.
     */
    targetCharacterId: bigint('target_character_id', { mode: 'number' }).references(
      () => character.id,
    ),
    kind: combatEventKindEnum('kind').notNull(),
    foeName: text('foe_name'),
    monsterId: bigint('monster_id', { mode: 'number' }).references(() => monster.id),
    /**
     * **Which mob**, from `fx.hit.targetId` — not which kind of mob, which is what `foe_name` and
     * `monster_id` already say. Five display names resolved to 70 distinct ids over 1,323 matched
     * hits with zero ids spanning two names, so every "targets per action" computed before this
     * column existed is a `count(distinct foe_name)` undercount (explorations/08).
     *
     * The game's own id, not a surrogate key: it is unique within a session and means nothing across
     * captures, so it references nothing and is never joined on outside one capture. Null for the
     * 72 captures recorded before the recorder kept `fx.hit`, for every non-`dealt` row, and for a
     * hit no `combatlog` entry matched unambiguously.
     */
    foeInstanceId: integer('foe_instance_id'),
    /**
     * What produced this hit, and which `missile_ability` row said so.
     *
     * **Both nullable, and they must stay so.** `combatlog` never names the source, so attribution
     * comes from `fx.projectile.missileId` — which exists for things that fly and not for melee.
     * The paladin is solved and the knight is not, so a hit that cannot be attributed stays
     * unattributed rather than being guessed into a bucket, exactly as `character_id` already is.
     * Null also covers the 72 captures recorded before the frames were kept: those can never be
     * back-filled, because the frames were dropped before storage.
     */
    sourceKind: combatSourceKindEnum('source_kind'),
    abilityId: bigint('ability_id', { mode: 'number' }).references(() => missileAbility.id),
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

/**
 * Every analytic number in roadmap 05 is a sum over `combat_event` grouped by wave and character.
 * Captures are immutable once loaded, so those sums are materialized inside the load transaction
 * and can never go stale — no query ever re-aggregates the 34k-row event table.
 *
 * **`element` is part of the grain and is nullable on purpose.** Elemental measures (`damage`,
 * `hits`, `crits`, `kills`, `damage_taken`, `mana_drained`) live on rows carrying an element;
 * non-elemental ones (`healing_done`, `healing_received`, `mana_restored`) live on the single
 * `element IS NULL` row per character, because their source entries carry no element at all. Each
 * measure is non-zero in exactly one family, so `SUM(col)` over a character's rows is correct
 * without a filter and nothing double-counts.
 *
 * The unique constraint is `NULLS NOT DISTINCT` — Postgres's default would treat every
 * `element IS NULL` row as unique and let the non-elemental grain duplicate silently.
 */
export const waveStat = pgTable(
  'wave_stat',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    waveId: bigint('wave_id', { mode: 'number' })
      .notNull()
      .references(() => wave.id, { onDelete: 'cascade' }),
    characterId: bigint('character_id', { mode: 'number' })
      .notNull()
      .references(() => character.id),
    element: elementEnum('element'),
    /** Σ `dealt.amount`. Damage *inflicted*, not damage-to-kill — foes overkill by ~13%. */
    damage: integer('damage').notNull().default(0),
    hits: integer('hits').notNull().default(0),
    crits: integer('crits').notNull().default(0),
    kills: integer('kills').notNull().default(0),
    /** Σ `healOther.amount` + `healSelf.amount`, keyed on the healer. */
    healingDone: integer('healing_done').notNull().default(0),
    /** Σ `healOther.amount`, keyed on `target_character_id` — the beneficiary, not the healer. */
    healingReceived: integer('healing_received').notNull().default(0),
    damageTaken: integer('damage_taken').notNull().default(0),
    /**
     * The roadmap's `mana_spent` is not measurable: `combat_event.mana` is overloaded by design —
     * on `potion` it is the amount restored, on `taken` it is mana drained by a foe — and spell
     * costs are not in the wire format at all. Two honest columns instead of one invented one.
     */
    manaRestored: integer('mana_restored').notNull().default(0),
    manaDrained: integer('mana_drained').notNull().default(0),
  },
  (table) => [
    unique('wave_stat_wave_character_element_key')
      .on(table.waveId, table.characterId, table.element)
      .nullsNotDistinct(),
  ],
);

/**
 * `wave_stat` rolled up to the capture, split three ways by `segment`. Every capture-level question
 * the report screen asks — damage share, crit rate, xp/gold per hour — must be answerable for boss
 * and trash separately, and folding boss waves into a capture average silently is the specific
 * mistake this table exists to prevent.
 *
 * It is rolled up **from `wave_stat`, never from `combat_event`**: one aggregation path, so the two
 * tables cannot disagree.
 *
 * Two grains share the table, distinguished by a null `character_id`:
 *
 * - **character rows** carry the combat measures, at the same nullable-`element` grain `wave_stat`
 *   uses.
 * - **party rows** (`character_id IS NULL`, `element IS NULL`) carry `duration_ms`, `xp` and
 *   `gold`. Those three belong to the party, not to anyone in it — `fx.xp`/`fx.gold` frames carry
 *   no `memberId` at all — so they are never divided across the roster. They are zero on character
 *   rows, and the combat measures are zero on party rows.
 *
 * Per-hour rates are **not** stored: they are one division the read layer does from `xp`/`gold` and
 * `duration_ms`, and storing them would be a second place for the same number to be wrong.
 */
export const captureStat = pgTable(
  'capture_stat',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    captureId: bigint('capture_id', { mode: 'number' })
      .notNull()
      .references(() => capture.id, { onDelete: 'cascade' }),
    /** Null on the party row, which is where `duration_ms`, `xp` and `gold` live. */
    characterId: bigint('character_id', { mode: 'number' }).references(() => character.id),
    element: elementEnum('element'),
    segment: captureSegmentEnum('segment').notNull(),
    damage: integer('damage').notNull().default(0),
    hits: integer('hits').notNull().default(0),
    crits: integer('crits').notNull().default(0),
    kills: integer('kills').notNull().default(0),
    healingDone: integer('healing_done').notNull().default(0),
    healingReceived: integer('healing_received').notNull().default(0),
    damageTaken: integer('damage_taken').notNull().default(0),
    manaRestored: integer('mana_restored').notNull().default(0),
    manaDrained: integer('mana_drained').notNull().default(0),
    /**
     * The summed span of the segment's waves — **not** capture wall-clock. Idle time between waves
     * is not hunting time and would deflate every per-hour rate. A wave the recording cut off has a
     * null `ended_at` and contributes nothing rather than an invented end.
     */
    durationMs: integer('duration_ms').notNull().default(0),
    xp: integer('xp').notNull().default(0),
    gold: integer('gold').notNull().default(0),
  },
  (table) => [
    unique('capture_stat_capture_character_element_segment_key')
      .on(table.captureId, table.characterId, table.element, table.segment)
      .nullsNotDistinct(),
  ],
);
