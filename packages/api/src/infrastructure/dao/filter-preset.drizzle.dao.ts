import { Inject, Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';

import type {
  FilterPresetDao,
  FilterPresetReadModel,
} from '../../application/dao/filter-preset.dao';
import { filterPreset } from '../../config/database/schemas/filter-preset.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

@Injectable()
export class DrizzleFilterPresetDao implements FilterPresetDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  /**
   * Ordered by vocation then key so the list is stable between calls. Which presets a vocation is
   * offered is `FilterPresetSet.listFor`, not this query — the rule belongs where it can be
   * unit-tested without a database.
   */
  async listPresets(): Promise<FilterPresetReadModel[]> {
    const rows = await this.handle
      .select({
        key: filterPreset.key,
        vocation: filterPreset.vocation,
        name: filterPreset.name,
        description: filterPreset.description,
        objective: filterPreset.objective,
        emphasis: filterPreset.emphasis,
      })
      .from(filterPreset)
      .orderBy(asc(filterPreset.vocation), asc(filterPreset.key));

    // The Postgres enum's literal union and the domain enum hold identical values; the same cast
    // `stat-calibration.drizzle.dao.ts` makes, kept honest by `enums.schema.ts`.
    return rows.map((row) => ({
      ...row,
      vocation: row.vocation as Vocation | null,
      objective: row.objective as PlannerObjective,
    }));
  }
}
