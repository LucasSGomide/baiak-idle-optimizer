import type { Element } from '../../domain/value-object/element.enum';
import type {
  ComparabilityProblemType,
  ComparabilityWarningType,
  IndependentVariableType,
} from '../../domain/value-object/run-pair-comparability.vo';
import type { SegmentDamageRateType } from './segment-damage.util';

/**
 * The 95% two-sided normal quantile. Named because a bare 1.96 in a formula is the kind of constant
 * that gets "tidied" to 2 by someone who does not know what it is.
 */
const Z_95 = 1.959_963_984_540_054;

export interface ElementDeltaType {
  element: Element;
  beforeDamagePerSecond: number;
  afterDamagePerSecond: number;
  /** `after − before`, in damage per second. */
  delta: number;
  /** `after / before`. Null when the before side measured nothing — a ratio to zero is undefined. */
  ratio: number | null;
  /** Lower and upper bound on {@link ratio} at 95%. Null exactly when `ratio` is. */
  ratioInterval: { low: number; high: number } | null;
}

export interface CharacterDeltaType {
  characterId: number;
  name: string;
  elements: ElementDeltaType[];
}

export interface RunPairComparisonType {
  beforeCaptureId: number;
  afterCaptureId: number;
  isComparable: boolean;
  problems: ReadonlyArray<ComparabilityProblemType>;
  warnings: ReadonlyArray<ComparabilityWarningType>;
  /** The node under test. Undefined whenever the pair is not comparable. */
  independentVariable: IndependentVariableType | undefined;
  /** Empty when the pair is not comparable — a delta with no attributable cause is a trap. */
  characters: CharacterDeltaType[];
  beforeSegmentDurationMs: number;
  afterSegmentDurationMs: number;
}

/**
 * **Assumption (ground rule 4):** the uncertainty on a rate is treated as counting noise on its
 * measured events — relative standard error `1/√n`. The interval on a ratio of two rates therefore
 * spans `ratio × (1 ± z·√(1/n₍before₎ + 1/n₍after₎))`.
 *
 * This is an approximation and deliberately a conservative-shaped one: it uses only the event
 * counts, which is all the aggregated read carries, and it never claims a hit's damage is constant.
 * What it gets right is the property that matters here — a segment with few events produces a wide
 * interval, so a 4.7-minute run cannot quietly pass itself off as a settled measurement. The
 * per-hit variance would tighten it and needs the raw events; that is not worth pulling tens of
 * thousands of rows for until a pair actually looks decisive.
 */
function ratioInterval(
  ratio: number,
  beforeHits: number,
  afterHits: number,
): { low: number; high: number } | null {
  if (beforeHits === 0 || afterHits === 0) return null;

  const relativeError = Z_95 * Math.sqrt(1 / beforeHits + 1 / afterHits);

  return { low: ratio * (1 - relativeError), high: ratio * (1 + relativeError) };
}

function elementDeltas(
  before: SegmentDamageRateType['characters'][number],
  after: SegmentDamageRateType['characters'][number],
): ElementDeltaType[] {
  const elements = new Set([
    ...before.elements.map((each) => each.element),
    ...after.elements.map((each) => each.element),
  ]);

  return [...elements]
    .map((element) => {
      const beforeElement = before.elements.find((each) => each.element === element);
      const afterElement = after.elements.find((each) => each.element === element);
      const beforeRate = beforeElement?.damagePerSecond ?? 0;
      const afterRate = afterElement?.damagePerSecond ?? 0;
      const ratio = beforeRate === 0 ? null : afterRate / beforeRate;

      return {
        element,
        beforeDamagePerSecond: beforeRate,
        afterDamagePerSecond: afterRate,
        delta: afterRate - beforeRate,
        ratio,
        ratioInterval:
          ratio === null
            ? null
            : ratioInterval(ratio, beforeElement?.hits ?? 0, afterElement?.hits ?? 0),
      };
    })
    .sort((left, right) => left.element.localeCompare(right.element));
}

/**
 * Per-element and per-character, never a blended total. `special_tactics` moved the paladin's
 * physical rate and left its holy rate untouched on the 2026-07-31 pair — folded into one number
 * that distinction disappears, and it is the distinction that says what the node does.
 */
export function toRunPairComparison(input: {
  before: SegmentDamageRateType;
  after: SegmentDamageRateType;
  isComparable: boolean;
  problems: ReadonlyArray<ComparabilityProblemType>;
  warnings: ReadonlyArray<ComparabilityWarningType>;
  independentVariable: IndependentVariableType | undefined;
}): RunPairComparisonType {
  const characters = input.isComparable
    ? input.before.characters.flatMap((before) => {
        const after = input.after.characters.find(
          (each) => each.characterId === before.characterId,
        );

        // A character measured on only one side has no delta. The roster check already refuses a
        // pair whose members differ, so this only fires when someone fought in one run and not the
        // other — reporting a change against zero would invent the difference.
        if (after === undefined) return [];

        return [
          {
            characterId: before.characterId,
            name: before.name,
            elements: elementDeltas(before, after),
          },
        ];
      })
    : [];

  return {
    beforeCaptureId: input.before.captureId,
    afterCaptureId: input.after.captureId,
    isComparable: input.isComparable,
    problems: input.problems,
    warnings: input.warnings,
    independentVariable: input.independentVariable,
    characters,
    beforeSegmentDurationMs: input.before.segmentDurationMs,
    afterSegmentDurationMs: input.after.segmentDurationMs,
  };
}
