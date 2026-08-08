import { Inject, Injectable } from '@nestjs/common';
import { and, avg, count, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';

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
 * Summed `amount` over the matched hits a predicate selects. `sum()` ignores nulls, which is the
 * absent-vs-zero rule the combat entity types — an unmeasured hit is not a hit worth nothing — and
 * the `coalesce` is for the group where every hit was unmeasured, not for the amounts inside it.
 */
function amountFrom(matched: SQL, predicate: SQL) {
  return sql<number>`coalesce(sum(${combatEvent.amount}) filter (where ${matched} and ${predicate}), 0)`.mapWith(
    Number,
  );
}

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

    const [ticks, damage, gaps] = await Promise.all([
      this.ticksByGroup(captureIds),
      this.damageByGroup(captureIds),
      this.basicGapsByGroup(captureIds),
    ]);

    return this.merge(ticks, damage, gaps);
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
        basicAmount: amountFrom(matched, sql`${combatEvent.sourceKind} = 'basic'`),
        spellAmount: amountFrom(matched, sql`${combatEvent.sourceKind} = 'spell'`),
        weaponElementAmount: amountFrom(matched, sql`${combatEvent.sourceKind} = 'weapon_element'`),
        // `is null` and not "everything else": a source kind added later must surface as its own
        // zero rather than quietly inflating the unattributed bucket.
        unattributedAmount: amountFrom(matched, sql`${combatEvent.sourceKind} is null`),
        basicHits:
          sql<number>`count(*) filter (where ${matched} and ${combatEvent.sourceKind} = 'basic')`.mapWith(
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

  /**
   * The swing cadence read off the damage, as a median rather than a mean: a basic hit landing
   * either side of a pause produces one enormous gap, and a mean of a heavy-tailed gap distribution
   * says nothing about the period. `percentile_cont` ignores the null `lag` produces on each
   * group's first row, which is why the count and the gap count differ by one per group.
   */
  private async basicGapsByGroup(captureIds: number[]) {
    const gaps = this.handle
      .select({
        captureId: wave.captureId,
        waveId: combatEvent.waveId,
        characterId: combatEvent.characterId,
        gapMs: sql<number>`extract(epoch from (${combatEvent.at} - lag(${combatEvent.at}) over (
          partition by ${combatEvent.waveId}, ${combatEvent.characterId} order by ${combatEvent.at}
        ))) * 1000`.as('gap_ms'),
      })
      .from(combatEvent)
      .innerJoin(wave, eq(wave.id, combatEvent.waveId))
      .where(
        and(
          inArray(wave.captureId, captureIds),
          eq(combatEvent.kind, 'dealt'),
          eq(combatEvent.sourceKind, 'basic'),
          isNotNull(combatEvent.characterId),
        ),
      )
      .as('gaps');

    return await this.handle
      .select({
        captureId: gaps.captureId,
        waveId: gaps.waveId,
        characterId: gaps.characterId,
        medianGapMs: sql<string | null>`percentile_cont(0.5) within group (order by ${gaps.gapMs})`,
      })
      .from(gaps)
      .groupBy(gaps.captureId, gaps.waveId, gaps.characterId);
  }

  private merge(
    ticks: Awaited<ReturnType<typeof this.ticksByGroup>>,
    damage: Awaited<ReturnType<typeof this.damageByGroup>>,
    gaps: Awaited<ReturnType<typeof this.basicGapsByGroup>>,
  ): AttackReconciliationRowReadModel[] {
    const rows = new Map<string, AttackReconciliationRowReadModel>();
    const keyOf = (waveId: number, characterId: number) => `${waveId}:${characterId}`;

    for (const row of ticks) {
      const characterId = row.characterId as number;

      rows.set(keyOf(row.waveId, characterId), {
        ...emptyRow(row, characterId),
        ticks: row.ticks,
        // `avg()` comes back as a numeric string, and as null only when the group is empty — which
        // cannot happen on a grouped count, but the type says it can.
        meanIntervalMs: row.meanIntervalMs === null ? null : Number(row.meanIntervalMs),
        emptyTicks: row.emptyTicks,
      });
    }

    for (const row of damage) {
      const characterId = row.characterId as number;
      const key = keyOf(row.waveId, characterId);
      const merged = rows.get(key) ?? emptyRow(row, characterId);

      merged.dealt = row.dealt;
      merged.matched = row.matched;
      merged.unmatched = row.dealt - row.matched;
      merged.matchedAmount = row.matchedAmount;
      merged.matchedAmountBySource = {
        basic: row.basicAmount,
        spell: row.spellAmount,
        weaponElement: row.weaponElementAmount,
        unattributed: row.unattributedAmount,
      };
      merged.basicHits = row.basicHits;

      rows.set(key, merged);
    }

    for (const row of gaps) {
      const target = rows.get(keyOf(row.waveId, row.characterId as number));

      // A gap group only exists where basic hits do, so its group is always one of the above —
      // unless every basic hit in it went to a character the roster never resolved, which the
      // damage query drops too.
      if (target === undefined) continue;

      // `percentile_cont` comes back as a numeric string, and as null for a group whose only gap
      // was the null `lag` on its first row — one hit, no period.
      target.basicGapMedianMs = row.medianGapMs === null ? null : Number(row.medianGapMs);
    }

    return [...rows.values()].sort(
      (a, b) => a.captureId - b.captureId || a.waveId - b.waveId || a.characterId - b.characterId,
    );
  }
}

/**
 * A group with its identity filled in and every counter at zero — the shape both halves of the
 * merge start from, so a counter added later cannot be initialised in one of them and forgotten in
 * the other.
 */
function emptyRow(
  row: { captureId: number; waveId: number; characterName: string; vocation: string },
  characterId: number,
): AttackReconciliationRowReadModel {
  return {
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
    matchedAmountBySource: { basic: 0, spell: 0, weaponElement: 0, unattributed: 0 },
    basicHits: 0,
    basicGapMedianMs: null,
  };
}
