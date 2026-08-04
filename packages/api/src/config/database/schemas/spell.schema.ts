import { bigint, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { spellElementEnum, spellGroupEnum, vocationEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * The 107 spells the client bundle carries, seeded from `data/spells.json`.
 *
 * `words` is the natural key and the join target for `cast_event.words` — the incantation exactly
 * as it appears on the wire, e.g. `exori dir san`. Nothing normalises it on either side.
 *
 * `element` and `group_name` are **derived**, not carried: a bundle row has neither. See
 * `reference/spell.mapper.ts` for both derivations and why they live there.
 */
export const spell = pgTable(
  'spell',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    words: text('words').notNull(),
    name: text('name').notNull(),
    vocs: vocationEnum('vocs').array().notNull(),
    element: spellElementEnum('element').notNull(),
    level: integer('level').notNull(),
    manaCost: integer('mana_cost').notNull(),
    /** The spell's own cooldown. It stacks on top of the group cooldown, it does not replace it. */
    cooldownMs: integer('cooldown_ms').notNull(),
    groupCooldownMs: integer('group_cooldown_ms').notNull(),
    groupName: spellGroupEnum('group_name').notNull(),
    /** Gold per cast, on the 16 runes only — null on every learned spell. */
    goldCost: integer('gold_cost'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('spell_words_key').on(table.words)],
);
