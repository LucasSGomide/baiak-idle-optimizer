import type { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { Element } from '../../domain/value-object/element.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The read behind a capture's damage *rate*, which is a different question from its report.
 *
 * `capture_report.dao.ts` reads `capture_stat`, rolled up once at ingest over the whole capture.
 * That rollup cannot answer this one: a rate has to be windowed to the stretch where the character
 * did not change, and the window is not known until it is read. So this goes to `combat_event`,
 * which is the only place the instant of each hit survives.
 *
 * It aggregates in SQL and returns counters, never events — a ten-minute capture holds tens of
 * thousands of rows and none of them are worth carrying into the application layer.
 */

export const SEGMENT_DAMAGE_DAO = Symbol('SegmentDamageDao');

/** The capture's own boundaries — what {@link HomogeneousSegment} is built from. */
export interface SegmentWindowReadModel {
  captureId: number;
  startedAt: Date;
  endedAt: Date | null;
  heterogeneousAt: Date | null;
}

/**
 * One `(character, kind, element)` group inside the segment.
 *
 * `kind` is carried rather than filtered away in SQL so that the rule "only `dealt` counts" is
 * stated once, in code, where it is tested — and so task 04's death frequency can read `taken`
 * from the same window without a second query shape.
 */
export interface SegmentEventGroupReadModel {
  characterId: number;
  characterName: string;
  vocation: Vocation;
  kind: CombatEventKind;
  /** Null for kinds the game reports without one — healing and potions carry no element. */
  element: Element | null;
  /**
   * Summed `amount` across the group, counting only the events that carried one. Absent amounts are
   * excluded rather than coerced to zero (`combat-event.entity.ts` types the distinction), which is
   * why this is meaningless without {@link measured}.
   */
  amount: number;
  /** Events in the group, whether or not they carried an `amount`. */
  events: number;
  /** Events that carried an `amount`. Below `events` means part of the group is unmeasured. */
  measured: number;
}

export interface SegmentDamageReadModel {
  window: SegmentWindowReadModel;
  groups: SegmentEventGroupReadModel[];
}

export interface SegmentDamageDao {
  /**
   * Undefined when no capture carries that id — the use case turns that into a 404.
   *
   * Groups cover the homogeneous segment only: events at or after the heterogeneity instant are
   * excluded in SQL, so the caller never has to remember to filter them.
   */
  findSegmentDamage(captureId: number): Promise<SegmentDamageReadModel | undefined>;
}
