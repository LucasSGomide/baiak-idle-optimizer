import { UnprocessableEntityException } from '@nestjs/common';

import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import type { Element } from '../../domain/value-object/element.enum';
import { HomogeneousSegment } from '../../domain/value-object/homogeneous-segment.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import type { SegmentDamageReadModel, SegmentEventGroupReadModel } from '../dao/segment-damage.dao';

const MS_PER_SECOND = 1000;

export interface SegmentElementRateType {
  element: Element;
  damage: number;
  /** Events that carried an `amount`, which is what {@link damage} is the sum of. */
  hits: number;
  /** Events with no `amount` at all. Non-zero means part of this element went unmeasured. */
  unmeasuredHits: number;
  damagePerSecond: number;
}

export interface SegmentCharacterRateType {
  characterId: number;
  name: string;
  vocation: Vocation;
  damage: number;
  hits: number;
  unmeasuredHits: number;
  damagePerSecond: number;
  elements: SegmentElementRateType[];
}

export interface SegmentDamageRateType {
  captureId: number;
  startedAt: Date;
  /** The instant the segment stops — the heterogeneity instant, or the capture's end. */
  segmentEndsAt: Date;
  segmentDurationMs: number;
  /**
   * Share of the capture's wall-clock the segment threw away. Null when the capture never closed.
   * Report this next to any rate taken from here: 2.8 usable minutes of a 10-minute run is a real
   * measurement and a weak one, and only this number says which.
   */
  discardedShare: number | null;
  characters: SegmentCharacterRateType[];
}

/**
 * Only `dealt` produces a damage rate. `taken` is the foe's output, `potion`, `healSelf` and
 * `healOther` are not damage at all, and folding any of them in inflates the figure every stat
 * weight is later divided by.
 */
function isDamage(group: SegmentEventGroupReadModel): boolean {
  return group.kind === CombatEventKind.DEALT && group.element !== null;
}

function perSecond(damage: number, durationMs: number): number {
  return damage / (durationMs / MS_PER_SECOND);
}

/**
 * Turns the DAO's counters into per-second rates over the segment's own duration.
 *
 * A segment with no damage in it raises rather than returning zero: a capture that recorded nothing
 * usable is a fact the caller can act on — re-record it — whereas a `0` rate is indistinguishable
 * from a character who fought and missed everything, and would silently calibrate a stat weight to
 * nothing.
 */
export function toSegmentDamageRate(readModel: SegmentDamageReadModel): SegmentDamageRateType {
  const segment = HomogeneousSegment.create(readModel.window);
  const damageGroups = readModel.groups.filter(isDamage);

  if (damageGroups.length === 0) {
    throw new UnprocessableEntityException(
      `Capture ${readModel.window.captureId} recorded no damage in its homogeneous segment`,
    );
  }

  const byCharacter = new Map<number, SegmentCharacterRateType>();

  for (const group of damageGroups) {
    const entry = byCharacter.get(group.characterId) ?? {
      characterId: group.characterId,
      name: group.characterName,
      vocation: group.vocation,
      damage: 0,
      hits: 0,
      unmeasuredHits: 0,
      damagePerSecond: 0,
      elements: [],
    };

    entry.damage += group.amount;
    entry.hits += group.measured;
    entry.unmeasuredHits += group.events - group.measured;
    entry.damagePerSecond = perSecond(entry.damage, segment.durationMs);
    entry.elements.push({
      element: group.element as Element,
      damage: group.amount,
      hits: group.measured,
      unmeasuredHits: group.events - group.measured,
      damagePerSecond: perSecond(group.amount, segment.durationMs),
    });

    byCharacter.set(group.characterId, entry);
  }

  return {
    captureId: readModel.window.captureId,
    startedAt: segment.startedAt,
    segmentEndsAt: segment.endsAt,
    segmentDurationMs: segment.durationMs,
    discardedShare: segment.discardedShare,
    characters: [...byCharacter.values()].sort((left, right) => right.damage - left.damage),
  };
}
