import { bigint, jsonb, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { plannerObjectiveEnum, vocationEnum } from './enums.schema';

/**
 * The named filters a talent tree can be ranked under — "Paladin holy", "Knight tank".
 *
 * `PlannerObjective` alone is too coarse to colour a tree with: `dps` weights every offensive stat,
 * so a Knight's physical build and a Sorcerer's fire build rank identically under it. A preset
 * narrows that to what one player actually cares about.
 *
 * **A row, not a constant, for one reason: adding a filter must never touch `packages/web`.** The
 * screen renders whatever the list endpoint returns, so a new filter is a seeder edit.
 *
 * `emphasis` is a **selector, not a weight table**. Each value multiplies the objective's own weight
 * for that stat key — which is where a measured `stat_calibration` row and the proven resistance
 * scaling live — so a preset can narrow and re-proportion but never overrule a measurement. The five
 * bare objectives are deliberately **not** rows: they are `FilterPreset.forObjective`, because rows
 * carrying an emphasis of 1 per `FLAT_WEIGHTS` key would be a second copy of that table.
 *
 * The unique key uses `NULLS NOT DISTINCT` so a shared (vocation-agnostic) preset collides with
 * itself on re-seed instead of accumulating duplicates, exactly as `stat_calibration` does.
 */
export const filterPreset = pgTable(
  'filter_preset',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** Stable identifier the client sends back to pick this filter — `paladin_holy`. */
    key: text('key').notNull(),
    /** Null when the preset is offered to every vocation. */
    vocation: vocationEnum('vocation'),
    name: text('name').notNull(),
    description: text('description').notNull(),
    /** Which stats are admitted at all, and how element terms are scaled. */
    objective: plannerObjectiveEnum('objective').notNull(),
    /**
     * Stat key → relative emphasis, `{ "dmg_holy": 1, "atkPct": 0.6 }`. A key absent from the map is
     * worth nothing under this preset. `jsonb` rather than a child table: the map is read whole,
     * never queried into, and a preset is meaningless without all of it.
     */
    emphasis: jsonb('emphasis').notNull().$type<Record<string, number>>(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('filter_preset_key_vocation_key').on(table.key, table.vocation).nullsNotDistinct(),
  ],
);
