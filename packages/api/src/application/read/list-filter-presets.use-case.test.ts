import { Test } from '@nestjs/testing';

import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { FILTER_PRESET_DAO } from '../dao/filter-preset.dao';
import {
  mockFilterPresetDaoFactory,
  mockFilterPresetReadModelFactory,
} from '../dao/filter-preset.dao.mock';
import { ListFilterPresetsUseCase } from './list-filter-presets.use-case';

async function makeSut() {
  const { mockFilterPresetDao } = mockFilterPresetDaoFactory();

  const { mockFilterPresetReadModel: mockPaladinPreset } = mockFilterPresetReadModelFactory();
  const { mockFilterPresetReadModel: mockKnightPreset } = mockFilterPresetReadModelFactory({
    key: 'knight_tank',
    vocation: Vocation.KNIGHT,
    name: 'Tank',
    objective: PlannerObjective.EHP,
    emphasis: { hpPct: 1, armorFlat: 1 },
  });
  const { mockFilterPresetReadModel: mockSharedPreset } = mockFilterPresetReadModelFactory({
    key: 'farming',
    vocation: null,
    name: 'Farming',
    objective: PlannerObjective.GOLD_PER_HOUR,
    emphasis: { lootPct: 1 },
  });

  mockFilterPresetDao.listPresets.mockResolvedValue([
    mockPaladinPreset,
    mockKnightPreset,
    mockSharedPreset,
  ]);

  const module = await Test.createTestingModule({
    providers: [
      ListFilterPresetsUseCase,
      { provide: FILTER_PRESET_DAO, useValue: mockFilterPresetDao },
    ],
  }).compile();

  return { sut: module.get(ListFilterPresetsUseCase), mockFilterPresetDao };
}

describe('ListFilterPresetsUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it("should return the vocation's own presets and the shared ones, never another vocation's", async () => {
      const { sut } = await makeSut();

      const keys = (await sut.execute(Vocation.PALADIN)).map((preset) => preset.key);

      expect(keys).toContain('paladin_holy');
      expect(keys).toContain('farming');
      expect(keys).not.toContain('knight_tank');
    });

    it('should append the five bare objectives to every vocation', async () => {
      const { sut } = await makeSut();

      for (const vocation of Object.values(Vocation)) {
        const presets = await sut.execute(vocation);

        for (const objective of Object.values(PlannerObjective)) {
          expect(presets.find((preset) => preset.key === objective)?.isPassThrough).toBe(true);
        }
      }
    });

    it('should mark a seeded preset as vocation-specific and a shared one as not', async () => {
      const { sut } = await makeSut();

      const presets = await sut.execute(Vocation.PALADIN);

      expect(presets.find((preset) => preset.key === 'paladin_holy')?.isVocationSpecific).toBe(
        true,
      );
      expect(presets.find((preset) => preset.key === 'farming')?.isVocationSpecific).toBe(false);
    });

    it('should still offer the objectives before anything is seeded', async () => {
      const { sut, mockFilterPresetDao } = await makeSut();
      mockFilterPresetDao.listPresets.mockResolvedValue([]);

      const presets = await sut.execute(Vocation.MONK);

      expect(presets.map((preset) => preset.key)).toEqual(Object.values(PlannerObjective));
    });

    it('should carry the emphasis map through so a client can show what a filter asks for', async () => {
      const { sut } = await makeSut();

      const presets = await sut.execute(Vocation.PALADIN);

      expect(presets.find((preset) => preset.key === 'paladin_holy')?.emphasis).toEqual({
        dmg_holy: 1,
        spellDmgPct: 0.8,
        atkPct: 0.6,
      });
    });
  });
});
