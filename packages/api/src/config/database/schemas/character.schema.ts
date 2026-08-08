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

import { equipSlotEnum, imbuementTierEnum, tierEnum, vocationEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';
import { imbuement } from './imbuement.schema';
import { item } from './item.schema';
import { rarityAttribute } from './rarity-attribute.schema';
import { talentNode } from './talent-node.schema';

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
 *
 * The two timestamps are **not** interchangeable. `captured_at` is frozen at the moment this build
 * was first seen and never moves again; `capture.start_snapshot_id` is resolved against it once and
 * then frozen too, so a mutable `captured_at` silently rots provenance (roadmap 54). `last_seen_at`
 * is what the dedupe path moves — it answers "how current is this row", which is the only question
 * that ever wanted a moving timestamp.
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
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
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

/** The talent allocation the snapshot proves. FK into `talent_node` — only known nodes. */
export const snapshotTalent = pgTable(
  'snapshot_talent',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    snapshotId: bigint('snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => characterSnapshot.id, { onDelete: 'cascade' }),
    nodeId: bigint('node_id', { mode: 'number' })
      .notNull()
      .references(() => talentNode.id),
    rank: integer('rank').notNull(),
  },
  (table) => [unique('snapshot_talent_snapshot_node_key').on(table.snapshotId, table.nodeId)],
);

/**
 * One row per worn piece. Rolled attributes and imbuements hang off this row, not the snapshot —
 * they belong to the piece.
 */
export const snapshotEquipment = pgTable(
  'snapshot_equipment',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    snapshotId: bigint('snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => characterSnapshot.id, { onDelete: 'cascade' }),
    slot: equipSlotEnum('slot').notNull(),
    itemId: bigint('item_id', { mode: 'number' })
      .notNull()
      .references(() => item.id),
    tier: tierEnum('tier').notNull(),
  },
  (table) => [unique('snapshot_equipment_snapshot_slot_key').on(table.snapshotId, table.slot)],
);

/** A rolled rarity attribute on a worn piece — `per_level × level` is what flattening reads. */
export const snapshotEquipmentAttr = pgTable(
  'snapshot_equipment_attr',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    snapshotEquipmentId: bigint('snapshot_equipment_id', { mode: 'number' })
      .notNull()
      .references(() => snapshotEquipment.id, { onDelete: 'cascade' }),
    rarityAttributeId: bigint('rarity_attribute_id', { mode: 'number' })
      .notNull()
      .references(() => rarityAttribute.id),
    level: integer('level').notNull(),
  },
  (table) => [
    unique('snapshot_equipment_attr_equipment_attribute_key').on(
      table.snapshotEquipmentId,
      table.rarityAttributeId,
    ),
  ],
);

/**
 * An applied imbuement on a worn piece. `ms_remaining` is hunt time left — volatile, outside the
 * build hash, refreshed in place when an unchanged build dedupes.
 */
export const snapshotImbuement = pgTable(
  'snapshot_imbuement',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    snapshotEquipmentId: bigint('snapshot_equipment_id', { mode: 'number' })
      .notNull()
      .references(() => snapshotEquipment.id, { onDelete: 'cascade' }),
    imbuementId: bigint('imbuement_id', { mode: 'number' })
      .notNull()
      .references(() => imbuement.id),
    tier: imbuementTierEnum('tier').notNull(),
    msRemaining: integer('ms_remaining').notNull(),
  },
  (table) => [
    unique('snapshot_imbuement_equipment_imbuement_key').on(
      table.snapshotEquipmentId,
      table.imbuementId,
    ),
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
