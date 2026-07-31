import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, isNotNull, lt, sum } from 'drizzle-orm';

import type {
  SegmentDamageDao,
  SegmentDamageReadModel,
  SegmentEventGroupReadModel,
} from '../../application/dao/segment-damage.dao';
import { capture, combatEvent, wave } from '../../config/database/schemas/capture.schema';
import { character } from '../../config/database/schemas/character.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { Element } from '../../domain/value-object/element.enum';
import { HomogeneousSegment } from '../../domain/value-object/homogeneous-segment.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * Two queries, and the order matters: the capture's boundaries are read first so the segment's end
 * can be computed **once**, by {@link HomogeneousSegment}, and then used as the event query's upper
 * bound. Re-deriving `min(ended_at, heterogeneous_at)` in SQL would put the rule in two places, and
 * the two drifting apart is precisely how a rate ends up divided by the wrong denominator.
 *
 * The aggregation happens in Postgres. A ten-minute capture holds tens of thousands of combat
 * events and the application layer has no use for any of them individually.
 */
@Injectable()
export class DrizzleSegmentDamageDao implements SegmentDamageDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async findSegmentDamage(captureId: number): Promise<SegmentDamageReadModel | undefined> {
    const windows = await this.handle
      .select({
        captureId: capture.id,
        startedAt: capture.startedAt,
        endedAt: capture.endedAt,
        heterogeneousAt: capture.heterogeneousAt,
      })
      .from(capture)
      .where(eq(capture.id, captureId));

    const window = windows[0];

    if (window === undefined) return undefined;

    return {
      window,
      groups: await this.groupsWithin(captureId, HomogeneousSegment.create(window)),
    };
  }

  /**
   * `lt` on the segment's end, never `lte`: an event recorded at the instant the build changed is
   * already on the far side of the change.
   *
   * `sum()` ignores null amounts, which is the absent-vs-zero rule getting the treatment it needs —
   * an unmeasured hit must not drag the average down. `count(amount)` counts only the rows that
   * carried one, so the caller can see how much of the group went unmeasured.
   */
  private async groupsWithin(
    captureId: number,
    segment: HomogeneousSegment,
  ): Promise<SegmentEventGroupReadModel[]> {
    const rows = await this.handle
      .select({
        characterId: combatEvent.characterId,
        characterName: character.name,
        vocation: character.vocation,
        kind: combatEvent.kind,
        element: combatEvent.element,
        amount: sum(combatEvent.amount),
        events: count(),
        measured: count(combatEvent.amount),
      })
      .from(combatEvent)
      .innerJoin(wave, eq(wave.id, combatEvent.waveId))
      // An event whose actor never resolved to a party member cannot be attributed, and a rate is
      // per character — so it is dropped here rather than pooled into an anonymous bucket.
      .innerJoin(character, eq(character.id, combatEvent.characterId))
      .where(
        and(
          eq(wave.captureId, captureId),
          isNotNull(combatEvent.characterId),
          lt(combatEvent.at, segment.endsAt),
        ),
      )
      .groupBy(
        combatEvent.characterId,
        character.name,
        character.vocation,
        combatEvent.kind,
        combatEvent.element,
      );

    return rows.map((row) => ({
      characterId: row.characterId as number,
      characterName: row.characterName,
      vocation: row.vocation as Vocation,
      kind: row.kind as CombatEventKind,
      element: row.element as Element | null,
      // `sum()` comes back as a numeric string, and as null when every amount in the group was
      // absent — which is a group of zero measured events, never a group worth zero damage.
      amount: Number(row.amount ?? 0),
      events: row.events,
      measured: row.measured,
    }));
  }
}
