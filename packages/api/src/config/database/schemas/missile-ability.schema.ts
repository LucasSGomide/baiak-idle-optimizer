import { bigint, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { combatSourceKindEnum, missileConfidenceEnum, vocationEnum } from './enums.schema';

/**
 * Which ability a `fx.projectile.missileId` is — the lookup that turns a number on the wire into an
 * attributed hit.
 *
 * **Seeded from measurement, never from the game bundle.** The `Prison` diagnostic paired four
 * spells to four ids bijectively at a median offset of −3 ms with a 22–31 ms spread, and found a
 * fifth sitting on the paladin's attack ticks 79/81 within 200 ms — the basic attack, isolated for
 * the first time (explorations/08). Nothing in the client publishes this mapping; it exists because
 * it was measured.
 *
 * Three consequences of that, all of them in the columns:
 *
 * - **`confidence` is per row.** Ids for spells nobody cast in that session are simply unknown, and
 *   a wrong row mislabels damage — worse than the null it replaces. An `unconfirmed` row is stored
 *   and refused as an answer rather than left out and re-guessed by the next reader.
 * - **`evidence` is required.** A number with no provenance cannot be audited against a later
 *   capture, and this table exists precisely so later captures can add to it.
 * - **`ability` is nullable.** A basic attack has no words; `missileId` 37 *is* the swing.
 *
 * Missile ids 15 (n=9) and 9 (n=7) matched neither cast nor swing — most likely monster ranged
 * attacks — and are deliberately absent rather than seeded as somebody's ability.
 */
export const missileAbility = pgTable(
  'missile_ability',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** The game's own `fx.projectile.missileId`. The natural key: one ability per id, measured. */
    missileId: integer('missile_id').notNull(),
    sourceKind: combatSourceKindEnum('source_kind').notNull(),
    /** The spell's words as `fx.cd` reports them — `exori dir san`. Null for a basic attack. */
    ability: text('ability'),
    /**
     * Who fires it, where that is known. Not part of the key: a missile id is the game's, not a
     * character's, and two vocations sharing one would be a finding rather than a duplicate row.
     */
    vocation: vocationEnum('vocation'),
    confidence: missileConfidenceEnum('confidence').notNull(),
    /** Where the pairing came from, in one line — the capture and the counts behind it. */
    evidence: text('evidence').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('missile_ability_missile_id_key').on(table.missileId)],
);
