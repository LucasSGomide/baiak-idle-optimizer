import { bigint, integer, pgTable, unique } from 'drizzle-orm/pg-core';

import { elementEnum } from './enums.schema';
import { monster } from './monster.schema';

/**
 * The audit trail for the `BASE` vs `OVERRIDE` resistance merge.
 *
 * The client shallow-merges a per-monster `OVERRIDE` table over a `BASE` one; where both name the
 * same element, `OVERRIDE` wins — settled empirically (bestiary + live combat capture, 2026-07-25),
 * which drops 60 monsters' `BASE` immunities. `monster_resist` holds the merged result, so this
 * table is the record of what the merge discarded. It is what survives if the game ever flips that
 * behaviour.
 */
export const resistConflict = pgTable(
  'resist_conflict',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    monsterId: bigint('monster_id', { mode: 'number' })
      .notNull()
      .references(() => monster.id, { onDelete: 'cascade' }),
    element: elementEnum('element').notNull(),
    /** The value `BASE` declared, before `OVERRIDE` replaced it. */
    baseValue: integer('base_value').notNull(),
  },
  (table) => [unique('resist_conflict_monster_element_key').on(table.monsterId, table.element)],
);
