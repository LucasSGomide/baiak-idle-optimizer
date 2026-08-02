import {
  bigint,
  boolean,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { calibrationObservableEnum, plannerObjectiveEnum, vocationEnum } from './enums.schema';

/**
 * What a stat point is actually worth, measured from controlled respec A/B runs.
 *
 * It replaces the assertion in `objective-weighting.vo.ts` that one point of `atkPct` equals one
 * point of `critChance`. Six experiments say otherwise — `atkPct` measured 1.56% of damage per
 * point against `dmg_holy`'s ~0.9%, and `attackSpeedPct` measured exactly zero while provably
 * raising the attack rate 12.8%.
 *
 * **Three things the first design of this table got wrong, all corrected by the data:**
 *
 * - **Provenance is a list of captures, not a pair.** Every usable experiment pools 3–5 runs a side;
 *   a single pair cannot separate the effect from between-run drift.
 * - **`vocation` is nullable and part of the key.** Battle Tactics measured +3.9% party damage on
 *   the knight and a tightly bounded null on the paladin. A weight is not always a property of the
 *   stat alone.
 * - **`observable` is recorded per row.** Damage rate resolved one stat of four; crit rate, attack
 *   interval and damage-per-hit resolved the rest. A weight whose measure is unrecorded cannot be
 *   audited or compared against a later run.
 *
 * The unique key uses `NULLS NOT DISTINCT` so the vocation-agnostic row for a stat key collides with
 * itself on re-seed instead of accumulating duplicates, exactly as `capture_stat` does.
 *
 * Full method and numbers: `measurements/2026-08-01-ab-stat-weights.md`.
 */
export const statCalibration = pgTable(
  'stat_calibration',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    /** The flattened stat key, matching `snapshot_stat.stat_key` — `atkPct`, `dmg_holy`. */
    statKey: text('stat_key').notNull(),
    objective: plannerObjectiveEnum('objective').notNull(),
    /** Null when the weight holds regardless of who spends the point. */
    vocation: vocationEnum('vocation'),
    /** Percent of damage per stat point. Zero is a legal, meaningful result. */
    weight: doublePrecision('weight').notNull(),
    /**
     * The **between-run** 95% bounds, never counting noise: the `1/√n` model runs about half the
     * real width once multiple runs per side exist. Null when only one measurement was taken.
     */
    intervalLow: doublePrecision('interval_low'),
    intervalHigh: doublePrecision('interval_high'),
    observable: calibrationObservableEnum('observable').notNull(),
    /**
     * The stat **totals** the contrast ran between — `atkPct` 22 → 8 — not talent ranks. A weight
     * per stat point needs the point counts, and ranks are not them. Stored so a caller can tell
     * how far outside the measured band it is extrapolating.
     */
    measuredFrom: doublePrecision('measured_from').notNull(),
    measuredTo: doublePrecision('measured_to').notNull(),
    /**
     * Every capture on both sides. Plain ids rather than an FK: a calibration is a published
     * finding, and deleting a capture must not silently delete the measurement made from it.
     */
    captureIds: integer('capture_ids').array().notNull().default([]),
    /**
     * False when the number reproduces but the mechanism does not make sense. `attackSpeedPct` is
     * the case in hand, and it stays in `UNVERIFIED_STAT_KEYS` despite having a row.
     */
    isExplained: boolean('is_explained').notNull().default(true),
    measuredAt: timestamp('measured_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('stat_calibration_stat_key_objective_vocation_key')
      .on(table.statKey, table.objective, table.vocation)
      .nullsNotDistinct(),
  ],
);
