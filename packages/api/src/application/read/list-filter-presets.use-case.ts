import { Inject, Injectable } from '@nestjs/common';

import type { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { FILTER_PRESET_DAO, type FilterPresetDao } from '../dao/filter-preset.dao';
import { toFilterPresetSet } from './filter-preset.mapper';

export type FilterPresetSummaryType = {
  key: string;
  name: string;
  description: string;
  objective: PlannerObjective;
  /** Stat key → relative emphasis. Empty for a bare objective, which narrows nothing. */
  emphasis: Record<string, number>;
  /** True for the five bare objectives — every stat the objective admits, at its own weight. */
  isPassThrough: boolean;
  /** False when the preset is offered to every vocation rather than seeded for this one. */
  isVocationSpecific: boolean;
};

/**
 * Every filter a vocation's tree can be ranked under.
 *
 * More than a pass-through, which is what earns it a use case: the seeded rows are read whole, the
 * malformed ones are dropped, and the five bare objectives are appended so a caller is never handed
 * a vocation with nothing to rank by — not even before the seeder has run.
 */
@Injectable()
export class ListFilterPresetsUseCase {
  constructor(@Inject(FILTER_PRESET_DAO) private readonly filterPresetDao: FilterPresetDao) {}

  async execute(vocation: Vocation): Promise<FilterPresetSummaryType[]> {
    const presets = toFilterPresetSet(await this.filterPresetDao.listPresets());

    return presets.listFor(vocation).map((preset) => ({
      key: preset.key,
      name: preset.name,
      description: preset.description,
      objective: preset.objective,
      emphasis: { ...preset.emphasis },
      isPassThrough: preset.isPassThrough,
      isVocationSpecific: preset.vocation !== null,
    }));
  }
}
