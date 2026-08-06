import {
  bigint,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { imbuementTierEnum } from './enums.schema';
import { gameSnapshot } from './game-snapshot.schema';

/**
 * One row per imbuement **and tier** — the three tiers of `critical hit` carry different values, so
 * the natural key encodes both (`critical hit:powerful`) and stays a single unique constraint. The
 * five elemental-damage imbuements share one category, so those are keyed by name instead
 * (`scorch:powerful`).
 *
 * Seeded from `data/imbuements.json`, which is transcribed from `docs/knowledge-base/wiki/03-imbuements.md` — the
 * bundle carries no imbuement table.
 *
 * `category` is the join target for `item.imb_cats`, matched on the raw string.
 */
export const imbuement = pgTable(
  'imbuement',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** `<game_id>:<tier>` — the row's identity, and what an observed imbuement resolves against. */
    gameKey: text('game_key').notNull(),
    /**
     * The imbuement's own id across all three tiers, as the game reports it on a character —
     * `dragonhide`, never the display name `Dragon Hide`.
     */
    gameId: text('game_id').notNull(),
    name: text('name').notNull(),
    // The category an item's `imb.cats` lists, e.g. `critical hit`, `skillboost axe`.
    category: text('category').notNull(),
    tier: imbuementTierEnum('tier').notNull(),
    effectKey: text('effect_key').notNull(),
    /** A percentage for leech/crit/absorb/convert, flat points for a skillboost or speed. */
    value: doublePrecision('value').notNull(),
    goldCost: integer('gold_cost').notNull(),
    /** 24h of hunt time everywhere — stored per row so a future tier-dependent duration fits. */
    durationMs: integer('duration_ms').notNull(),
    /** Strike only: a second effect that does not move with the tier. Null on the other 21. */
    bonusEffectKey: text('bonus_effect_key'),
    bonusValue: doublePrecision('bonus_value'),
    firstSeenSnapshotId: bigint('first_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    lastSeenSnapshotId: bigint('last_seen_snapshot_id', { mode: 'number' })
      .notNull()
      .references(() => gameSnapshot.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('imbuement_game_key_key').on(table.gameKey)],
);
