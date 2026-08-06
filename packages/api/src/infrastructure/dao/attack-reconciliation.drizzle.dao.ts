import { Inject, Injectable } from '@nestjs/common';
import { and, avg, count, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import type {
  AttackReconciliationDao,
  AttackReconciliationRowReadModel,
} from '../../application/dao/attack-reconciliation.dao';
import { attackTick, combatEvent, wave } from '../../config/database/schemas/capture.schema';
import { character } from '../../config/database/schemas/character.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The window a tick accounts for is `[at, at + interval_ms)` — forward-looking and half-open. The
 * tick reports the interval the *next* attack will take, and damage lands at or after the swing
 * that produced it, so a backward window would credit an attack with damage dealt before it
 * happened. Half-open so that back-to-back ticks partition the timeline instead of overlapping on
 * their shared instant.
 *
 * `interval_ms` is double precision, so the interval is built with `make_interval(secs => …)`
 * rather than by rounding to whole milliseconds — the sub-millisecond part is the reason the column
 * is not an integer.
 */
const TICK_WINDOW = sql`make_interval(secs => ${attackTick.intervalMs} / 1000.0)`;

/**
 * Two queries and a merge in TypeScript rather than one query with a `FULL OUTER JOIN`.
 *
 * The join has to be full: a character can have ticks and no damage (the "extra attacks miss"
 * explanation) or damage and no ticks (a second damage source), and collapsing either into an
 * absent row would delete the finding. Postgres will do that join, but the two sides are already
 * aggregated by then, so the merge costs a few hundred rows in memory and keeps both halves
 * readable as the counts they are.
 *
 * Both halves aggregate in SQL. The p_rapid pair alone spans ~12k combat events and none of them
 * are worth carrying up individually.
 */
@Injectable()
export class DrizzleAttackReconciliationDao implements AttackReconciliationDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async listReconciliation(captureIds: number[]): Promise<AttackReconciliationRowReadModel[]> {
    if (captureIds.length === 0) return [];

    const [ticks, damage] = await Promise.all([
      this.ticksByGroup(captureIds),
      this.damageByGroup(captureIds),
    ]);

    return this.merge(ticks, damage);
  }

  /**
   * `empty_ticks` is the direct test of "the extra attacks miss": a tick whose own interval holds no
   * `dealt` event by the same character produced nothing the log can see.
   */
  private async ticksByGroup(captureIds: number[]) {
    return await this.handle
      .select({
        captureId: wave.captureId,
        waveId: attackTick.waveId,
        characterId: attackTick.characterId,
        characterName: character.name,
        vocation: character.vocation,
        ticks: count(),
        meanIntervalMs: avg(attackTick.intervalMs),
        emptyTicks: sql<number>`count(*) filter (where not exists (
          select 1 from ${combatEvent}
          where ${combatEvent.waveId} = ${attackTick.waveId}
            and ${combatEvent.characterId} = ${attackTick.characterId}
            and ${combatEvent.kind} = 'dealt'
            and ${combatEvent.at} >= ${attackTick.at}
            and ${combatEvent.at} < ${attackTick.at} + ${TICK_WINDOW}
        ))`.mapWith(Number),
      })
      .from(attackTick)
      .innerJoin(wave, eq(wave.id, attackTick.waveId))
      // A tick whose member never resolved to a party character cannot be attributed, and every
      // question here is per character — so it is dropped rather than pooled anonymously.
      .innerJoin(character, eq(character.id, attackTick.characterId))
      .where(and(inArray(wave.captureId, captureIds), isNotNull(attackTick.characterId)))
      .groupBy(
        wave.captureId,
        attackTick.waveId,
        attackTick.characterId,
        character.name,
        character.vocation,
      );
  }

  /**
   * `sum(amount)` ignores nulls, which is the absent-vs-zero rule the combat entity types: an
   * unmeasured hit must not be counted as a hit worth nothing.
   */
  private async damageByGroup(captureIds: number[]) {
    const matched = sql`exists (
      select 1 from ${attackTick}
      where ${attackTick.waveId} = ${combatEvent.waveId}
        and ${attackTick.characterId} = ${combatEvent.characterId}
        and ${combatEvent.at} >= ${attackTick.at}
        and ${combatEvent.at} < ${attackTick.at} + ${TICK_WINDOW}
    )`;

    return await this.handle
      .select({
        captureId: wave.captureId,
        waveId: combatEvent.waveId,
        characterId: combatEvent.characterId,
        characterName: character.name,
        vocation: character.vocation,
        dealt: count(),
        matched: sql<number>`count(*) filter (where ${matched})`.mapWith(Number),
        matchedAmount:
          sql<number>`coalesce(sum(${combatEvent.amount}) filter (where ${matched}), 0)`.mapWith(
            Number,
          ),
      })
      .from(combatEvent)
      .innerJoin(wave, eq(wave.id, combatEvent.waveId))
      .innerJoin(character, eq(character.id, combatEvent.characterId))
      .where(
        and(
          inArray(wave.captureId, captureIds),
          eq(combatEvent.kind, 'dealt'),
          isNotNull(combatEvent.characterId),
        ),
      )
      .groupBy(
        wave.captureId,
        combatEvent.waveId,
        combatEvent.characterId,
        character.name,
        character.vocation,
      );
  }

  private merge(
    ticks: Awaited<ReturnType<typeof this.ticksByGroup>>,
    damage: Awaited<ReturnType<typeof this.damageByGroup>>,
  ): AttackReconciliationRowReadModel[] {
    const rows = new Map<string, AttackReconciliationRowReadModel>();
    const keyOf = (waveId: number, characterId: number) => `${waveId}:${characterId}`;

    for (const row of ticks) {
      const characterId = row.characterId as number;

      rows.set(keyOf(row.waveId, characterId), {
        captureId: row.captureId,
        waveId: row.waveId,
        characterId,
        characterName: row.characterName,
        vocation: row.vocation as Vocation,
        ticks: row.ticks,
        // `avg()` comes back as a numeric string, and as null only when the group is empty — which
        // cannot happen on a grouped count, but the type says it can.
        meanIntervalMs: row.meanIntervalMs === null ? null : Number(row.meanIntervalMs),
        emptyTicks: row.emptyTicks,
        dealt: 0,
        matched: 0,
        unmatched: 0,
        matchedAmount: 0,
      });
    }

    for (const row of damage) {
      const characterId = row.characterId as number;
      const key = keyOf(row.waveId, characterId);
      const existing = rows.get(key);

      const merged = existing ?? {
        captureId: row.captureId,
        waveId: row.waveId,
        characterId,
        characterName: row.characterName,
        vocation: row.vocation as Vocation,
        ticks: 0,
        meanIntervalMs: null,
        emptyTicks: 0,
        dealt: 0,
        matched: 0,
        unmatched: 0,
        matchedAmount: 0,
      };

      merged.dealt = row.dealt;
      merged.matched = row.matched;
      merged.unmatched = row.dealt - row.matched;
      merged.matchedAmount = row.matchedAmount;

      rows.set(key, merged);
    }

    return [...rows.values()].sort(
      (a, b) => a.captureId - b.captureId || a.waveId - b.waveId || a.characterId - b.characterId,
    );
  }
}
