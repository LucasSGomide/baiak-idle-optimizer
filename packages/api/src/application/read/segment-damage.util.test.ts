import { UnprocessableEntityException } from '@nestjs/common';

import { mockGroup, mockSegmentDamageReadModelFactory } from '../dao/segment-damage.dao.mock';
import type { SegmentDamageReadModel, SegmentEventGroupReadModel } from '../dao/segment-damage.dao';
import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { toSegmentDamageRate } from './segment-damage.util';

/** Exactly five minutes, so a per-second figure is readable by eye. */
const STARTED_AT = new Date('2026-07-31T21:56:00.000Z');
const ENDED_AT = new Date('2026-07-31T22:01:00.000Z');

function makeSut(props?: { groups?: SegmentEventGroupReadModel[]; heterogeneousAt?: Date | null }) {
  const { mockSegmentDamageReadModel } = mockSegmentDamageReadModelFactory();
  const readModel: SegmentDamageReadModel = {
    window: {
      captureId: 11,
      startedAt: STARTED_AT,
      endedAt: ENDED_AT,
      heterogeneousAt: props?.heterogeneousAt ?? null,
    },
    groups: props?.groups ?? mockSegmentDamageReadModel.groups,
  };

  return { readModel };
}

const paladin = (rate: ReturnType<typeof toSegmentDamageRate>) =>
  rate.characters.find((each) => each.characterId === 1);

describe('toSegmentDamageRate', () => {
  it('should divide summed damage by the segment duration, per element per character', () => {
    const { readModel } = makeSut({
      groups: [mockGroup({ amount: 300_000, events: 600, measured: 600 })],
    });

    const result = toSegmentDamageRate(readModel);

    // 300,000 over 300 seconds.
    expect(paladin(result)?.elements[0]?.damagePerSecond).toBe(1000);
    expect(paladin(result)?.damagePerSecond).toBe(1000);
  });

  it('should keep each element on its own rate rather than blending them', () => {
    const { readModel } = makeSut({
      groups: [
        mockGroup({ element: Element.HOLY, amount: 300_000, events: 600, measured: 600 }),
        mockGroup({ element: Element.PHYSICAL, amount: 60_000, events: 300, measured: 300 }),
      ],
    });

    const result = toSegmentDamageRate(readModel);
    const rates = paladin(result)?.elements ?? [];

    expect(rates).toHaveLength(2);
    expect(rates.find((each) => each.element === Element.HOLY)?.damagePerSecond).toBe(1000);
    expect(rates.find((each) => each.element === Element.PHYSICAL)?.damagePerSecond).toBe(200);
    expect(paladin(result)?.damagePerSecond).toBe(1200);
  });

  it('should exclude an event with no amount from the sum rather than counting it as zero', () => {
    const { readModel } = makeSut({
      // 600 events, only 500 of which carried an amount.
      groups: [mockGroup({ amount: 300_000, events: 600, measured: 500 })],
    });

    const result = toSegmentDamageRate(readModel);

    expect(paladin(result)?.hits).toBe(500);
    expect(paladin(result)?.unmeasuredHits).toBe(100);
    // The rate is the measured damage over time — the 100 absent amounts neither add zero damage
    // nor dilute it.
    expect(paladin(result)?.damagePerSecond).toBe(1000);
  });

  it.each([
    CombatEventKind.TAKEN,
    CombatEventKind.POTION,
    CombatEventKind.HEAL_SELF,
    CombatEventKind.HEAL_OTHER,
  ])('should never let a %s event contribute to the rate', (kind) => {
    const { readModel } = makeSut({
      groups: [
        mockGroup({ amount: 300_000, events: 600, measured: 600 }),
        mockGroup({ kind, amount: 999_999, events: 500, measured: 500 }),
      ],
    });

    const result = toSegmentDamageRate(readModel);

    expect(paladin(result)?.damage).toBe(300_000);
    expect(paladin(result)?.damagePerSecond).toBe(1000);
  });

  it('should report the segment duration and the discarded share', () => {
    const { readModel } = makeSut({
      // One minute in, leaving four of the five minutes discarded.
      heterogeneousAt: new Date('2026-07-31T21:57:00.000Z'),
    });

    const result = toSegmentDamageRate(readModel);

    expect(result.segmentDurationMs).toBe(60_000);
    expect(result.segmentEndsAt).toEqual(new Date('2026-07-31T21:57:00.000Z'));
    expect(result.discardedShare).toBeCloseTo(0.8, 10);
  });

  it('should divide by the segment rather than the capture when the two differ', () => {
    const groups = [mockGroup({ amount: 300_000, events: 600, measured: 600 })];
    const { readModel } = makeSut({
      groups,
      heterogeneousAt: new Date('2026-07-31T21:57:00.000Z'),
    });

    const result = toSegmentDamageRate(readModel);

    // 300,000 over the 60 usable seconds, not over the 300 the capture declares.
    expect(paladin(result)?.damagePerSecond).toBe(5000);
  });

  it('should raise rather than return a zero rate when the segment holds no damage', () => {
    const { readModel } = makeSut({
      groups: [mockGroup({ kind: CombatEventKind.TAKEN, element: null })],
    });

    expect(() => toSegmentDamageRate(readModel)).toThrow(UnprocessableEntityException);
  });

  it('should raise when the segment holds no events at all', () => {
    const { readModel } = makeSut({ groups: [] });

    expect(() => toSegmentDamageRate(readModel)).toThrow(UnprocessableEntityException);
  });

  it('should rank characters by damage', () => {
    const { readModel } = makeSut();

    const result = toSegmentDamageRate(readModel);

    expect(result.characters.map((each) => each.characterId)).toEqual([1, 2]);
  });
});
