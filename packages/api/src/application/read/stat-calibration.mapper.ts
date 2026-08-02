import { StatCalibration, StatCalibrationSet } from '../../domain/value-object/stat-calibration.vo';
import type { StatCalibrationReadModel } from '../dao/stat-calibration.dao';

/**
 * Rows into the set that prices a ladder.
 *
 * A row that fails the value object's own rules — fewer than two captures, no contrast between the
 * two stat totals, an inverted interval — is **dropped rather than raised on**. A calibration is
 * seeded reference data: one bad row must not take down every planner that reads the table, and the
 * flat fallback is a defined behaviour, not a degraded one.
 */
export function toStatCalibrationSet(
  rows: ReadonlyArray<StatCalibrationReadModel>,
): StatCalibrationSet {
  const calibrations = rows.flatMap((row) => {
    try {
      return [StatCalibration.create(row)];
    } catch {
      return [];
    }
  });

  return StatCalibrationSet.create(calibrations);
}
