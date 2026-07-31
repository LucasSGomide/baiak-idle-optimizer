import { ComparabilityReason } from '../../domain/value-object/comparability-reason.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { toRunPairComparison } from './run-pair-comparison.util';
import type { SegmentDamageRateType } from './segment-damage.util';

/** Capture 12's measured paladin rates, rounded — 855.0 physical and 326.9 holy. */
function rateOf(props: {
  captureId: number;
  physical: number;
  physicalHits: number;
  holy?: number;
}): SegmentDamageRateType {
  return {
    captureId: props.captureId,
    startedAt: new Date('2026-07-31T22:07:55.137Z'),
    segmentEndsAt: new Date('2026-07-31T22:12:54.257Z'),
    segmentDurationMs: 299_120,
    discardedShare: 0,
    characters: [
      {
        characterId: 1,
        name: 'Finório',
        vocation: Vocation.PALADIN,
        damage: props.physical,
        hits: props.physicalHits,
        unmeasuredHits: 0,
        damagePerSecond: props.physical,
        elements: [
          {
            element: Element.PHYSICAL,
            damage: props.physical,
            hits: props.physicalHits,
            unmeasuredHits: 0,
            damagePerSecond: props.physical,
          },
          {
            element: Element.HOLY,
            damage: props.holy ?? 326.9,
            hits: 211,
            unmeasuredHits: 0,
            damagePerSecond: props.holy ?? 326.9,
          },
        ],
      },
    ],
  };
}

function makeSut(props?: {
  isComparable?: boolean;
  beforeHits?: number;
  afterHits?: number;
  before?: number;
  after?: number;
}) {
  return toRunPairComparison({
    before: rateOf({
      captureId: 12,
      physical: props?.before ?? 855.0,
      physicalHits: props?.beforeHits ?? 543,
    }),
    after: rateOf({
      captureId: 11,
      physical: props?.after ?? 910.7,
      physicalHits: props?.afterHits ?? 559,
    }),
    isComparable: props?.isComparable ?? true,
    problems:
      props?.isComparable === false
        ? [{ reason: ComparabilityReason.DIFFERENT_HUNT, detail: 'x' }]
        : [],
    warnings: [],
    independentVariable:
      props?.isComparable === false
        ? undefined
        : { gameKey: 'p_tactics', characterId: 1, before: 0, after: 3 },
  });
}

const physicalOf = (result: ReturnType<typeof makeSut>) =>
  result.characters[0]?.elements.find((each) => each.element === Element.PHYSICAL);

const widthOf = (result: ReturnType<typeof makeSut>) => {
  const interval = physicalOf(result)?.ratioInterval;

  return interval === null || interval === undefined ? 0 : interval.high - interval.low;
};

describe('toRunPairComparison', () => {
  it('should report the per-element delta and ratio for a comparable pair', () => {
    const result = makeSut();

    expect(result.isComparable).toBe(true);
    expect(physicalOf(result)?.delta).toBeCloseTo(55.7, 5);
    expect(physicalOf(result)?.ratio).toBeCloseTo(910.7 / 855.0, 10);
  });

  it('should keep an unchanged element visibly unchanged rather than blending it away', () => {
    const result = makeSut();
    const holy = result.characters[0]?.elements.find((each) => each.element === Element.HOLY);

    expect(holy?.delta).toBe(0);
    expect(holy?.ratio).toBe(1);
  });

  it('should carry the differing node and its rank change', () => {
    expect(makeSut().independentVariable).toEqual({
      gameKey: 'p_tactics',
      characterId: 1,
      before: 0,
      after: 3,
    });
  });

  it('should widen the interval as the smaller segment holds fewer events', () => {
    const wide = makeSut({ beforeHits: 20, afterHits: 559 });
    const narrow = makeSut({ beforeHits: 543, afterHits: 559 });

    expect(widthOf(wide)).toBeGreaterThan(widthOf(narrow));
  });

  it('should keep widening as the count falls further', () => {
    const widths = [400, 100, 25].map((hits) => widthOf(makeSut({ beforeHits: hits })));

    expect(widths[1]).toBeGreaterThan(widths[0] as number);
    expect(widths[2]).toBeGreaterThan(widths[1] as number);
  });

  it('should span the observed ratio', () => {
    const result = makeSut();
    const interval = physicalOf(result)?.ratioInterval;
    const ratio = physicalOf(result)?.ratio as number;

    expect(interval?.low).toBeLessThan(ratio);
    expect(interval?.high).toBeGreaterThan(ratio);
  });

  it('should report no ratio when the before side measured nothing', () => {
    const result = makeSut({ before: 0, beforeHits: 0 });

    expect(physicalOf(result)?.ratio).toBeNull();
    expect(physicalOf(result)?.ratioInterval).toBeNull();
  });

  it('should report no deltas at all for a pair it refused', () => {
    const result = makeSut({ isComparable: false });

    expect(result.characters).toHaveLength(0);
    expect(result.independentVariable).toBeUndefined();
    expect(result.problems).toHaveLength(1);
  });
});
