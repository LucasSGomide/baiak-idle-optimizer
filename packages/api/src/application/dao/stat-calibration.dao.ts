import type { CalibrationObservable } from '../../domain/value-object/calibration-observable.enum';
import type { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The measured stat weights, read whole.
 *
 * There is no filtered lookup here on purpose: the table holds one row per measured stat and will
 * for a long time — six experiments have produced six weights — so a per-key round trip would cost
 * more than the whole set. The picking rule lives in `StatCalibrationSet`, where it is unit-testable
 * without a database.
 */

export const STAT_CALIBRATION_DAO = Symbol('StatCalibrationDao');

export interface StatCalibrationReadModel {
  statKey: string;
  objective: PlannerObjective;
  vocation: Vocation | null;
  weight: number;
  intervalLow: number | null;
  intervalHigh: number | null;
  observable: CalibrationObservable;
  measuredFrom: number;
  measuredTo: number;
  captureIds: number[];
  isExplained: boolean;
  measuredAt: Date;
}

export interface StatCalibrationDao {
  /** Every calibrated weight. Empty before the seeder runs, which every caller must tolerate. */
  listCalibrations(): Promise<StatCalibrationReadModel[]>;
}
