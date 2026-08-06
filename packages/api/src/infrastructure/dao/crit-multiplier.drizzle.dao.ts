import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';

import type {
  CritMultiplierDao,
  CritMultiplierRowReadModel,
} from '../../application/dao/crit-multiplier.dao';
import { combatEvent, wave } from '../../config/database/schemas/capture.schema';
import { character } from '../../config/database/schemas/character.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { Element } from '../../domain/value-object/element.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * `avg()` over `amount`, split by `crit`, in Postgres. Two aggregates in one pass rather than two
 * queries, because the whole point is the ratio between them and computing it from two scans of a
 * 34,000-row table invites the two scans to disagree about which rows they saw.
 *
 * The division happens here, not in SQL: `nullif` would express it, but the null it produces is
 * indistinguishable from "no rows", and those are different answers a caller has to be able to
 * tell apart.
 */
@Injectable()
export class DrizzleCritMultiplierDao implements CritMultiplierDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async listCritMultipliers(captureIds: number[]): Promise<CritMultiplierRowReadModel[]> {
    return await this.aggregate(captureIds, false);
  }

  async listCritMultipliersByFoe(captureIds: number[]): Promise<CritMultiplierRowReadModel[]> {
    return await this.aggregate(captureIds, true);
  }

  private async aggregate(
    captureIds: number[],
    byFoe: boolean,
  ): Promise<CritMultiplierRowReadModel[]> {
    const filters: SQL[] = [
      eq(combatEvent.kind, 'dealt'),
      isNotNull(combatEvent.characterId),
      // A hit the game reported without a number cannot enter a mean either way. `avg()` would skip
      // it anyway; excluding it here keeps the counts and the means describing the same rows.
      isNotNull(combatEvent.amount),
    ];

    // Empty means every capture — the multiplier is a corpus-wide measure, and narrowing it is the
    // caller's deliberate act rather than the default.
    if (captureIds.length > 0) filters.push(inArray(wave.captureId, captureIds));

    const rows = await this.handle
      .select({
        characterId: combatEvent.characterId,
        characterName: character.name,
        vocation: character.vocation,
        element: combatEvent.element,
        foeName: byFoe ? combatEvent.foeName : sql<null>`null`,
        critHits: sql<number>`count(*) filter (where ${combatEvent.crit})`.mapWith(Number),
        nonCritHits: sql<number>`count(*) filter (where not ${combatEvent.crit})`.mapWith(Number),
        critMean: sql<string | null>`avg(${combatEvent.amount}) filter (where ${combatEvent.crit})`,
        nonCritMean: sql<
          string | null
        >`avg(${combatEvent.amount}) filter (where not ${combatEvent.crit})`,
        events: count(),
      })
      .from(combatEvent)
      .innerJoin(wave, eq(wave.id, combatEvent.waveId))
      // An event whose actor never resolved to a party member cannot be attributed to a build, and
      // a multiplier is a property of one — so it is dropped rather than pooled anonymously.
      .innerJoin(character, eq(character.id, combatEvent.characterId))
      .where(and(...filters))
      .groupBy(
        combatEvent.characterId,
        character.name,
        character.vocation,
        combatEvent.element,
        ...(byFoe ? [combatEvent.foeName] : []),
      );

    return rows.map((row) => {
      // `avg()` comes back as a numeric string, and as null when the filter matched nothing.
      const critMean = row.critMean === null ? null : Number(row.critMean);
      const nonCritMean = row.nonCritMean === null ? null : Number(row.nonCritMean);

      return {
        characterId: row.characterId as number,
        characterName: row.characterName,
        vocation: row.vocation as Vocation,
        element: row.element as Element | null,
        ...(byFoe ? { foeName: row.foeName } : {}),
        critHits: row.critHits,
        nonCritHits: row.nonCritHits,
        critMean,
        nonCritMean,
        multiplier:
          critMean === null || nonCritMean === null || nonCritMean === 0
            ? null
            : critMean / nonCritMean,
      };
    });
  }
}
