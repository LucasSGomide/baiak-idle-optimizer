import { FilterPreset, FilterPresetSet } from '../../domain/value-object/filter-preset.vo';
import type { FilterPresetReadModel } from '../dao/filter-preset.dao';

/**
 * Rows into the set of filters a tree can be ranked under.
 *
 * A row that fails the value object's own rules — an empty emphasis map, a negative multiplier — is
 * **dropped rather than raised on**, the same call `toStatCalibrationSet` makes. Presets are seeded
 * reference data: one malformed row must not take down the planner, and the five bare objectives are
 * always appended, so a caller is never left with nothing to rank by.
 */
export function toFilterPresetSet(rows: ReadonlyArray<FilterPresetReadModel>): FilterPresetSet {
  const presets = rows.flatMap((row) => {
    try {
      return [FilterPreset.create(row)];
    } catch {
      return [];
    }
  });

  return FilterPresetSet.create(presets);
}
