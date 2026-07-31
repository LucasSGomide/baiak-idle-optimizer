import { ApiProperty } from '@nestjs/swagger';

import type {
  SegmentCharacterRateType,
  SegmentDamageRateType,
  SegmentElementRateType,
} from '../../../application/read/get-segment-damage-rate.use-case';
import type { Element } from '../../../domain/value-object/element.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import { ApiElementProperty, ApiVocationProperty } from '../decorator/api-enums.decorator';

export class SegmentElementRateResponseDto {
  @ApiElementProperty()
  element!: Element;

  @ApiProperty({ example: 366_000 })
  damage!: number;

  @ApiProperty({ example: 774, description: 'Events that carried an amount' })
  hits!: number;

  @ApiProperty({
    example: 0,
    description: 'Events with no amount at all — excluded from damage, never counted as zero',
  })
  unmeasuredHits!: number;

  @ApiProperty({ example: 1310.2 })
  damagePerSecond!: number;

  static from(rate: SegmentElementRateType): SegmentElementRateResponseDto {
    const dto = new SegmentElementRateResponseDto();
    dto.element = rate.element;
    dto.damage = rate.damage;
    dto.hits = rate.hits;
    dto.unmeasuredHits = rate.unmeasuredHits;
    dto.damagePerSecond = rate.damagePerSecond;
    return dto;
  }
}

export class SegmentCharacterRateResponseDto {
  @ApiProperty({ example: 1 })
  characterId!: number;

  @ApiProperty({ example: 'Finório' })
  name!: string;

  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({ example: 426_000 })
  damage!: number;

  @ApiProperty({ example: 974 })
  hits!: number;

  @ApiProperty({ example: 0 })
  unmeasuredHits!: number;

  @ApiProperty({ example: 1525.0 })
  damagePerSecond!: number;

  @ApiProperty({ type: [SegmentElementRateResponseDto] })
  elements!: SegmentElementRateResponseDto[];

  static from(rate: SegmentCharacterRateType): SegmentCharacterRateResponseDto {
    const dto = new SegmentCharacterRateResponseDto();
    dto.characterId = rate.characterId;
    dto.name = rate.name;
    dto.vocation = rate.vocation;
    dto.damage = rate.damage;
    dto.hits = rate.hits;
    dto.unmeasuredHits = rate.unmeasuredHits;
    dto.damagePerSecond = rate.damagePerSecond;
    dto.elements = rate.elements.map((each) => SegmentElementRateResponseDto.from(each));
    return dto;
  }
}

export class SegmentDamageRateResponseDto {
  @ApiProperty({ example: 11 })
  captureId!: number;

  @ApiProperty({ example: '2026-07-31T21:56:21.410Z' })
  startedAt!: Date;

  @ApiProperty({
    example: '2026-07-31T22:01:16.765Z',
    description: 'Where the segment stops — the heterogeneity instant, or the capture end',
  })
  segmentEndsAt!: Date;

  @ApiProperty({ example: 295_355 })
  segmentDurationMs!: number;

  /**
   * Declares `type: Number` explicitly (gotcha #7). `nullable: true` on its own makes Nest emit
   * `"type": "object"`, and Orval turns that into an index signature — which would lose exactly the
   * unknown-vs-nothing-discarded distinction this field exists for.
   */
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 0.72,
    description:
      'Share of the capture wall-clock the segment discarded. Null when the capture never closed',
  })
  discardedShare!: number | null;

  @ApiProperty({ type: [SegmentCharacterRateResponseDto] })
  characters!: SegmentCharacterRateResponseDto[];

  static from(rate: SegmentDamageRateType): SegmentDamageRateResponseDto {
    const dto = new SegmentDamageRateResponseDto();
    dto.captureId = rate.captureId;
    dto.startedAt = rate.startedAt;
    dto.segmentEndsAt = rate.segmentEndsAt;
    dto.segmentDurationMs = rate.segmentDurationMs;
    dto.discardedShare = rate.discardedShare;
    dto.characters = rate.characters.map((each) => SegmentCharacterRateResponseDto.from(each));
    return dto;
  }
}
