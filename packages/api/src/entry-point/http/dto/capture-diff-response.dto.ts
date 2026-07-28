import { ApiProperty } from '@nestjs/swagger';

import type { CharacterPresence } from '../../../application/read/character-presence.enum';
import type { CaptureSegment } from '../../../domain/value-object/capture-segment.enum';
import {
  ApiCaptureSegmentProperty,
  ApiCharacterPresenceProperty,
} from '../decorator/api-enums.decorator';

/**
 * Every number on this payload is nullable and declares `type: Number` (gotcha #7). `nullable: true`
 * alone makes Nest emit `"type": "object"`, Orval turns that into an index signature, and the
 * null-versus-zero distinction the diff exists to preserve dies in codegen.
 */
const NULLABLE_NUMBER = {
  type: Number,
  nullable: true,
  description: 'Null when the value is unknown on that side — never 0',
} as const;

export class DeltaResponseDto {
  @ApiProperty({ ...NULLABLE_NUMBER, example: 0.3454 })
  before!: number | null;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 0.3721 })
  after!: number | null;

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 0.0267,
    description:
      'Null when either side is unknown — never a delta against a zero that is not there',
  })
  delta!: number | null;
}

export class CharacterDeltaResponseDto {
  @ApiProperty({ example: 7 })
  characterId!: number;

  @ApiProperty({ example: 'Finório' })
  name!: string;

  @ApiCharacterPresenceProperty()
  presence!: CharacterPresence;

  @ApiProperty({ type: DeltaResponseDto })
  damageShare!: DeltaResponseDto;

  @ApiProperty({ type: DeltaResponseDto })
  critRate!: DeltaResponseDto;

  @ApiProperty({ type: DeltaResponseDto })
  healShare!: DeltaResponseDto;

  @ApiProperty({
    type: DeltaResponseDto,
    description: 'A rate, not a total: two captures of different length have incomparable sums',
  })
  damagePerHour!: DeltaResponseDto;
}

export class SegmentDiffResponseDto {
  @ApiCaptureSegmentProperty()
  segment!: CaptureSegment;

  @ApiProperty({ type: DeltaResponseDto })
  xpPerHour!: DeltaResponseDto;

  @ApiProperty({ type: DeltaResponseDto })
  goldPerHour!: DeltaResponseDto;

  @ApiProperty({ type: [CharacterDeltaResponseDto] })
  characters!: CharacterDeltaResponseDto[];
}

export class CaptureDiffResponseDto {
  @ApiProperty({ example: 1 })
  beforeId!: number;

  @ApiProperty({ example: 2 })
  afterId!: number;

  @ApiProperty({
    type: [String],
    description:
      'Why this comparison may mislead — different hunt, different party, mismatched window ' +
      'lengths, or a capture whose state changed mid-run. Rendering the diff without these is a bug',
    example: [
      'Window lengths differ by more than 25%. Rare procs in the shorter capture are noisy.',
    ],
  })
  warnings!: string[];

  @ApiProperty({
    description: 'Always true — a delta of a disputed rate is still disputed',
    example: true,
  })
  critRateIsDisputed!: boolean;

  @ApiProperty({
    type: [SegmentDiffResponseDto],
    description: 'Boss beside trash, never blended',
  })
  segments!: SegmentDiffResponseDto[];
}
