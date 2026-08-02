import { Inject, Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';

import { statCalibration } from '../../config/database/schemas/stat-calibration.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { CalibrationObservable } from '../../domain/value-object/calibration-observable.enum';
import type { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import type {
  StatCalibrationDao,
  StatCalibrationReadModel,
} from '../../application/dao/stat-calibration.dao';

@Injectable()
export class DrizzleStatCalibrationDao implements StatCalibrationDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  /**
   * Ordered by stat key then vocation so the set is stable between calls. Resolution order —
   * vocation-specific before vocation-agnostic — is `StatCalibrationSet`'s job, not the query's:
   * encoding it in SQL would put the rule somewhere it cannot be unit-tested.
   */
  async listCalibrations(): Promise<StatCalibrationReadModel[]> {
    const rows = await this.handle
      .select({
        statKey: statCalibration.statKey,
        objective: statCalibration.objective,
        vocation: statCalibration.vocation,
        weight: statCalibration.weight,
        intervalLow: statCalibration.intervalLow,
        intervalHigh: statCalibration.intervalHigh,
        observable: statCalibration.observable,
        measuredFrom: statCalibration.measuredFrom,
        measuredTo: statCalibration.measuredTo,
        captureIds: statCalibration.captureIds,
        isExplained: statCalibration.isExplained,
        measuredAt: statCalibration.measuredAt,
      })
      .from(statCalibration)
      .orderBy(asc(statCalibration.statKey), asc(statCalibration.vocation));

    // The Postgres enum's literal union and the domain enum hold identical values; the cast is the
    // same one `talent-tree.drizzle.dao.ts` makes, and `enums.schema.ts` is what keeps them equal.
    return rows.map((row) => ({
      ...row,
      objective: row.objective as PlannerObjective,
      vocation: row.vocation as Vocation | null,
      observable: row.observable as CalibrationObservable,
    }));
  }
}
