import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { mockFilterPresetReadModelFactory } from '../dao/filter-preset.dao.mock';
import { toFilterPresetSet } from './filter-preset.mapper';
import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';

describe('toFilterPresetSet', () => {
  it('should build presets from rows without importing a Drizzle schema', () => {
    // Non-negotiable 1 / gotcha #3, asserted rather than assumed: the mapper is the seam, so it is
    // the file that would drift first if a row type were used as a domain type.
    const source = readFileSync(join(__dirname, 'filter-preset.mapper.ts'), 'utf8');

    expect(source).not.toMatch(/config\/database/);
    expect(source).not.toMatch(/drizzle/);
  });

  it('should map a row onto a preset that resolves for its vocation', () => {
    const { mockFilterPresetReadModel } = mockFilterPresetReadModelFactory();

    const sut = toFilterPresetSet([mockFilterPresetReadModel]);
    const preset = sut.find('paladin_holy', Vocation.PALADIN);

    expect(preset?.name).toBe('Holy damage');
    expect(preset?.objective).toBe(PlannerObjective.DPS);
    expect(preset?.emphasisFor('dmg_holy')).toBe(1);
  });

  it('should drop a malformed row rather than take down every filter with it', () => {
    const { mockFilterPresetReadModel: good } = mockFilterPresetReadModelFactory();
    const { mockFilterPresetReadModel: empty } = mockFilterPresetReadModelFactory({
      key: 'broken',
      emphasis: {},
    });
    const { mockFilterPresetReadModel: negative } = mockFilterPresetReadModelFactory({
      key: 'inverted',
      emphasis: { hpPct: -1 },
    });

    const sut = toFilterPresetSet([good, empty, negative]);

    expect(sut.all.map((preset) => preset.key)).toEqual(['paladin_holy']);
  });

  it('should still offer the five objectives when every row is malformed', () => {
    const { mockFilterPresetReadModel } = mockFilterPresetReadModelFactory({ emphasis: {} });

    const sut = toFilterPresetSet([mockFilterPresetReadModel]);

    expect(sut.listFor(Vocation.PALADIN).map((preset) => preset.key)).toEqual(
      Object.values(PlannerObjective),
    );
  });
});
