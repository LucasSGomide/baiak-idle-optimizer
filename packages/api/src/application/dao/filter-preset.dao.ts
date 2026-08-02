import type { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The seeded filter presets, read whole.
 *
 * No per-vocation query on purpose: the table holds a few dozen rows and will, so filtering in
 * Postgres would cost a round trip to save nothing. Which presets a vocation is offered — its own,
 * the shared ones, and the five bare objectives — is `FilterPresetSet.listFor`, where it is
 * unit-testable without a database.
 */

export const FILTER_PRESET_DAO = Symbol('FilterPresetDao');

export interface FilterPresetReadModel {
  key: string;
  vocation: Vocation | null;
  name: string;
  description: string;
  objective: PlannerObjective;
  /** Stat key → relative emphasis. A selector, not a weight — see `FilterPreset`. */
  emphasis: Record<string, number>;
}

export interface FilterPresetDao {
  /** Every seeded preset. Empty before the seeder runs, which every caller must tolerate. */
  listPresets(): Promise<FilterPresetReadModel[]>;
}
