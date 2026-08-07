import { Inject, Injectable } from '@nestjs/common';
import { asc } from 'drizzle-orm';

import type {
  MissileAbilityDao,
  MissileAbilityReadModel,
} from '../../application/dao/missile-ability.dao';
import { missileAbility } from '../../config/database/schemas/missile-ability.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { CombatSourceKind } from '../../domain/value-object/combat-source-kind.enum';
import type { MissileConfidence } from '../../domain/value-object/missile-confidence.enum';

@Injectable()
export class DrizzleMissileAbilityDao implements MissileAbilityDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  /**
   * Five rows today and unlikely ever to be many: this is a measured map, and a row only exists
   * because a capture produced it. No pagination, no filter — the caller wants all of it.
   */
  async listAll(): Promise<MissileAbilityReadModel[]> {
    const rows = await this.handle
      .select({
        id: missileAbility.id,
        missileId: missileAbility.missileId,
        sourceKind: missileAbility.sourceKind,
        ability: missileAbility.ability,
        confidence: missileAbility.confidence,
      })
      .from(missileAbility)
      .orderBy(asc(missileAbility.missileId));

    return rows.map((row) => ({
      ...row,
      sourceKind: row.sourceKind as CombatSourceKind,
      confidence: row.confidence as MissileConfidence,
    }));
  }
}
