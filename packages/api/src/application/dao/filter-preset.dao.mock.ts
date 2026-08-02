import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import type { FilterPresetDao, FilterPresetReadModel } from './filter-preset.dao';

/** A preset row shaped like the seeded ones — the Paladin holy filter, which is the worked example. */
export function mockFilterPresetReadModelFactory(overrides?: Partial<FilterPresetReadModel>): {
  mockFilterPresetReadModel: FilterPresetReadModel;
} {
  return {
    mockFilterPresetReadModel: {
      key: 'paladin_holy',
      vocation: Vocation.PALADIN,
      name: 'Holy damage',
      description: 'Holy damage and the spell power behind it',
      objective: PlannerObjective.DPS,
      emphasis: { dmg_holy: 1, spellDmgPct: 0.8, atkPct: 0.6 },
      ...overrides,
    },
  };
}

export function mockFilterPresetDaoFactory(): {
  mockFilterPresetDao: jest.Mocked<FilterPresetDao>;
} {
  const mockFilterPresetDao: jest.Mocked<FilterPresetDao> = {
    listPresets: jest.fn().mockResolvedValue([]),
  };

  return { mockFilterPresetDao };
}
