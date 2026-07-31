import { ApiProperty } from '@nestjs/swagger';

import type {
  CharacterDeltaType,
  ElementDeltaType,
  RunPairComparisonType,
} from '../../../application/read/compare-run-pair.use-case';
import type {
  ComparabilityReason,
  ComparabilityWarning,
} from '../../../domain/value-object/comparability-reason.enum';
import type { Element } from '../../../domain/value-object/element.enum';
import type { IndependentVariableType } from '../../../domain/value-object/run-pair-comparability.vo';
import {
  ApiComparabilityReasonProperty,
  ApiComparabilityWarningProperty,
  ApiElementProperty,
} from '../decorator/api-enums.decorator';

export class PairRatioIntervalResponseDto {
  @ApiProperty({ example: 0.98 })
  low!: number;

  @ApiProperty({ example: 1.15 })
  high!: number;
}

export class ComparabilityProblemResponseDto {
  @ApiComparabilityReasonProperty()
  reason!: ComparabilityReason;

  @ApiProperty({ example: 'Both captures link start snapshot 10' })
  detail!: string;
}

export class ComparabilityWarningResponseDto {
  @ApiComparabilityWarningProperty()
  warning!: ComparabilityWarning;

  @ApiProperty({ example: 'character 3 was level 178 then 181' })
  detail!: string;
}

export class IndependentVariableResponseDto {
  @ApiProperty({ example: 'p_tactics' })
  gameKey!: string;

  @ApiProperty({ example: 1 })
  characterId!: number;

  @ApiProperty({ example: 0 })
  before!: number;

  @ApiProperty({ example: 3 })
  after!: number;

  static from(variable: IndependentVariableType): IndependentVariableResponseDto {
    const dto = new IndependentVariableResponseDto();
    dto.gameKey = variable.gameKey;
    dto.characterId = variable.characterId;
    dto.before = variable.before;
    dto.after = variable.after;
    return dto;
  }
}

export class PairElementDeltaResponseDto {
  @ApiElementProperty()
  element!: Element;

  @ApiProperty({ example: 855.0 })
  beforeDamagePerSecond!: number;

  @ApiProperty({ example: 910.7 })
  afterDamagePerSecond!: number;

  @ApiProperty({ example: 55.7 })
  delta!: number;

  /** `type: Number` is explicit (gotcha #7) — `nullable` alone would codegen as an index signature. */
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 1.065,
    description: 'after / before. Null when the before side measured nothing',
  })
  ratio!: number | null;

  @ApiProperty({
    type: PairRatioIntervalResponseDto,
    nullable: true,
    description: '95% interval on the ratio, widening as either segment holds fewer events',
  })
  ratioInterval!: PairRatioIntervalResponseDto | null;

  static from(delta: ElementDeltaType): PairElementDeltaResponseDto {
    const dto = new PairElementDeltaResponseDto();
    dto.element = delta.element;
    dto.beforeDamagePerSecond = delta.beforeDamagePerSecond;
    dto.afterDamagePerSecond = delta.afterDamagePerSecond;
    dto.delta = delta.delta;
    dto.ratio = delta.ratio;
    dto.ratioInterval = delta.ratioInterval;
    return dto;
  }
}

export class PairCharacterDeltaResponseDto {
  @ApiProperty({ example: 1 })
  characterId!: number;

  @ApiProperty({ example: 'Finório' })
  name!: string;

  @ApiProperty({ type: [PairElementDeltaResponseDto] })
  elements!: PairElementDeltaResponseDto[];

  static from(delta: CharacterDeltaType): PairCharacterDeltaResponseDto {
    const dto = new PairCharacterDeltaResponseDto();
    dto.characterId = delta.characterId;
    dto.name = delta.name;
    dto.elements = delta.elements.map((each) => PairElementDeltaResponseDto.from(each));
    return dto;
  }
}

export class RunPairComparisonResponseDto {
  @ApiProperty({ example: 12 })
  beforeCaptureId!: number;

  @ApiProperty({ example: 11 })
  afterCaptureId!: number;

  @ApiProperty({
    example: true,
    description: 'False whenever `problems` is non-empty — the two are the same statement',
  })
  isComparable!: boolean;

  @ApiProperty({
    type: [ComparabilityProblemResponseDto],
    description: 'Every reason the pair cannot be read as one experiment, not just the first',
  })
  problems!: ComparabilityProblemResponseDto[];

  @ApiProperty({
    type: [ComparabilityWarningResponseDto],
    description: 'Facts to weigh that do not disqualify the pair on their own',
  })
  warnings!: ComparabilityWarningResponseDto[];

  @ApiProperty({
    type: IndependentVariableResponseDto,
    nullable: true,
    description: 'The one node under test. Null whenever the pair is not comparable',
  })
  independentVariable!: IndependentVariableResponseDto | null;

  @ApiProperty({
    type: [PairCharacterDeltaResponseDto],
    description: 'Empty when the pair is not comparable — a delta with no attributable cause',
  })
  characters!: PairCharacterDeltaResponseDto[];

  @ApiProperty({ example: 295_355 })
  beforeSegmentDurationMs!: number;

  @ApiProperty({ example: 295_355 })
  afterSegmentDurationMs!: number;

  static from(comparison: RunPairComparisonType): RunPairComparisonResponseDto {
    const dto = new RunPairComparisonResponseDto();
    dto.beforeCaptureId = comparison.beforeCaptureId;
    dto.afterCaptureId = comparison.afterCaptureId;
    dto.isComparable = comparison.isComparable;
    dto.problems = comparison.problems.map((problem) => ({ ...problem }));
    dto.warnings = comparison.warnings.map((warning) => ({ ...warning }));
    dto.independentVariable =
      comparison.independentVariable === undefined
        ? null
        : IndependentVariableResponseDto.from(comparison.independentVariable);
    dto.characters = comparison.characters.map((each) => PairCharacterDeltaResponseDto.from(each));
    dto.beforeSegmentDurationMs = comparison.beforeSegmentDurationMs;
    dto.afterSegmentDurationMs = comparison.afterSegmentDurationMs;
    return dto;
  }
}
