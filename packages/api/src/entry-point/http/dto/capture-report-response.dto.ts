import { ApiProperty } from '@nestjs/swagger';

import type {
  ReportElementReadModel,
  ReportCharacterReadModel,
} from '../../../application/dao/capture-report.dao';
import type {
  CaptureReportCharacterType,
  CaptureReportSegmentType,
  CaptureReportType,
} from '../../../application/read/get-capture-report.use-case';
import type { CaptureKind } from '../../../domain/value-object/capture-kind.enum';
import type { CaptureSegment } from '../../../domain/value-object/capture-segment.enum';
import type { Element } from '../../../domain/value-object/element.enum';
import type { HeterogeneityReason } from '../../../domain/value-object/heterogeneity-reason.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  ApiCaptureKindProperty,
  ApiCaptureSegmentProperty,
  ApiElementProperty,
  ApiHeterogeneityReasonProperty,
  ApiVocationProperty,
} from '../decorator/api-enums.decorator';

/**
 * Every nullable ratio on this payload declares `type: Number` (gotcha #7). `nullable: true` alone
 * makes Nest emit `"type": "object"`, Orval turns that into an index signature, and the
 * null-vs-zero distinction this endpoint exists to preserve dies in codegen. This DTO is unusually
 * exposed to it — five of its fields are nullable numbers by design.
 */
const NULLABLE_RATIO = {
  type: Number,
  nullable: true,
  description: 'Null when the denominator is zero — unknown, never 0',
} as const;

export class ReportElementResponseDto {
  @ApiElementProperty()
  element!: Element;

  @ApiProperty({ example: 12_929 })
  damage!: number;

  @ApiProperty({ example: 1894 })
  hits!: number;

  @ApiProperty({ example: 60 })
  crits!: number;

  @ApiProperty({ example: 214 })
  kills!: number;

  @ApiProperty({ example: 3490 })
  damageTaken!: number;

  @ApiProperty({ example: 0 })
  manaDrained!: number;

  static from(readModel: ReportElementReadModel): ReportElementResponseDto {
    const dto = new ReportElementResponseDto();
    dto.element = readModel.element;
    dto.damage = readModel.damage;
    dto.hits = readModel.hits;
    dto.crits = readModel.crits;
    dto.kills = readModel.kills;
    dto.damageTaken = readModel.damageTaken;
    dto.manaDrained = readModel.manaDrained;
    return dto;
  }
}

export class ReportCharacterResponseDto {
  @ApiProperty({ example: 1 })
  characterId!: number;

  @ApiProperty({ example: 'Finório' })
  name!: string;

  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({ example: 12_929 })
  damage!: number;

  @ApiProperty({ example: 1894 })
  hits!: number;

  @ApiProperty({ example: 60 })
  crits!: number;

  @ApiProperty({ example: 214 })
  kills!: number;

  @ApiProperty({ example: 12_266 })
  healingDone!: number;

  @ApiProperty({ example: 498 })
  healingReceived!: number;

  @ApiProperty({ example: 3490 })
  damageTaken!: number;

  @ApiProperty({ example: 400, description: 'Mana restored by potions — the sustain measure' })
  manaRestored!: number;

  @ApiProperty({ example: 25, description: 'Mana drained by foes, not mana spent on spells' })
  manaDrained!: number;

  @ApiProperty({ ...NULLABLE_RATIO, example: 0.3454 })
  damageShare!: number | null;

  @ApiProperty({
    ...NULLABLE_RATIO,
    example: 0.0319,
    description:
      'Measured crit rate, unmodified. The payload flags it disputed — never publish it bare',
  })
  critRate!: number | null;

  @ApiProperty({ ...NULLABLE_RATIO, example: 0.98 })
  healShare!: number | null;

  @ApiProperty({ type: [ReportElementResponseDto] })
  elements!: ReportElementResponseDto[];

  static from(readModel: CaptureReportCharacterType): ReportCharacterResponseDto {
    const dto = new ReportCharacterResponseDto();
    dto.characterId = readModel.characterId;
    dto.name = readModel.name;
    dto.vocation = readModel.vocation;
    dto.damage = readModel.damage;
    dto.hits = readModel.hits;
    dto.crits = readModel.crits;
    dto.kills = readModel.kills;
    dto.healingDone = readModel.healingDone;
    dto.healingReceived = readModel.healingReceived;
    dto.damageTaken = readModel.damageTaken;
    dto.manaRestored = readModel.manaRestored;
    dto.manaDrained = readModel.manaDrained;
    dto.damageShare = readModel.damageShare;
    dto.critRate = readModel.critRate;
    dto.healShare = readModel.healShare;
    dto.elements = readModel.elements.map((element: ReportCharacterReadModel['elements'][number]) =>
      ReportElementResponseDto.from(element),
    );
    return dto;
  }
}

export class ReportSegmentResponseDto {
  @ApiCaptureSegmentProperty()
  segment!: CaptureSegment;

  @ApiProperty({
    example: 7_380_000,
    description: 'Summed wave spans, not capture wall-clock — idle time is not hunting time',
  })
  durationMs!: number;

  @ApiProperty({ example: 2_280_000 })
  xp!: number;

  @ApiProperty({ example: 127_000 })
  gold!: number;

  @ApiProperty({ ...NULLABLE_RATIO, example: 1_112_195 })
  xpPerHour!: number | null;

  @ApiProperty({ ...NULLABLE_RATIO, example: 61_951 })
  goldPerHour!: number | null;

  @ApiProperty({ type: [ReportCharacterResponseDto] })
  characters!: ReportCharacterResponseDto[];

  static from(readModel: CaptureReportSegmentType): ReportSegmentResponseDto {
    const dto = new ReportSegmentResponseDto();
    dto.segment = readModel.segment;
    dto.durationMs = readModel.durationMs;
    dto.xp = readModel.xp;
    dto.gold = readModel.gold;
    dto.xpPerHour = readModel.xpPerHour;
    dto.goldPerHour = readModel.goldPerHour;
    dto.characters = readModel.characters.map((character) =>
      ReportCharacterResponseDto.from(character),
    );
    return dto;
  }
}

export class CaptureReportResponseDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({
    type: String,
    example: 'respec A — full magic',
    nullable: true,
    description: "The operator's label for the run. Null when it was never named",
  })
  name!: string | null;

  @ApiCaptureKindProperty()
  kind!: CaptureKind;

  @ApiProperty({ type: String, example: 'Glooth Bandit', nullable: true })
  huntName!: string | null;

  @ApiProperty({ example: '2026-01-01T00:00:00.000Z' })
  startedAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  endedAt!: Date | null;

  @ApiProperty({ example: false })
  isHeterogeneous!: boolean;

  @ApiHeterogeneityReasonProperty()
  reason!: HeterogeneityReason | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  heterogeneousAt!: Date | null;

  @ApiProperty({
    example: true,
    description:
      "The game's bonuses panel disagrees with the measured crit rate. Every crit figure must be " +
      'rendered with that caveat visible',
  })
  critRateIsDisputed!: boolean;

  @ApiProperty({
    type: [ReportSegmentResponseDto],
    description: 'Always boss, trash and all — boss waves are never folded into an average',
  })
  segments!: ReportSegmentResponseDto[];

  static from(readModel: CaptureReportType): CaptureReportResponseDto {
    const dto = new CaptureReportResponseDto();
    dto.id = readModel.id;
    dto.name = readModel.name;
    dto.kind = readModel.kind;
    dto.huntName = readModel.huntName;
    dto.startedAt = readModel.startedAt;
    dto.endedAt = readModel.endedAt;
    dto.isHeterogeneous = readModel.isHeterogeneous;
    dto.reason = readModel.reason;
    dto.heterogeneousAt = readModel.heterogeneousAt;
    dto.critRateIsDisputed = readModel.critRateIsDisputed;
    dto.segments = readModel.segments.map((segment) => ReportSegmentResponseDto.from(segment));
    return dto;
  }
}
