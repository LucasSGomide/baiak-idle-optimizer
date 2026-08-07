import { ApiProperty } from '@nestjs/swagger';

import type {
  CaptureListItemReadModel,
  PartyLevelRangeReadModel,
} from '../../../application/dao/capture.dao';
import type { CaptureKind } from '../../../domain/value-object/capture-kind.enum';
import type { HeterogeneityReason } from '../../../domain/value-object/heterogeneity-reason.enum';
import {
  ApiCaptureKindProperty,
  ApiHeterogeneityReasonProperty,
} from '../decorator/api-enums.decorator';

export class PartyLevelRangeResponseDto {
  @ApiProperty({ example: 118 })
  min!: number;

  @ApiProperty({ example: 120 })
  max!: number;

  static from(readModel: PartyLevelRangeReadModel): PartyLevelRangeResponseDto {
    const dto = new PartyLevelRangeResponseDto();
    dto.min = readModel.min;
    dto.max = readModel.max;
    return dto;
  }
}

export class CaptureResponseDto {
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

  // Every nullable property states its `type` explicitly. `nullable: true` on its own makes Nest
  // emit `"type": "object"`, and Orval turns that into `{ [key: string]: unknown }` — the field
  // silently stops being a string on the web side.
  @ApiProperty({
    type: String,
    example: 'Troll Cave',
    nullable: true,
    description: 'Null when the capture names a hunt the reference data does not know',
  })
  huntName!: string | null;

  @ApiProperty({ example: '2026-01-01T00:00:00.000Z' })
  startedAt!: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-01-01T02:03:00.000Z',
    nullable: true,
    description: 'Null when the capture never closed',
  })
  endedAt!: Date | null;

  @ApiProperty({
    example: false,
    description:
      'True when the party build did not hold still — the numbers inside may not compare',
  })
  isHeterogeneous!: boolean;

  @ApiHeterogeneityReasonProperty()
  reason!: HeterogeneityReason | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    example: '2026-01-01T01:22:00.000Z',
    nullable: true,
    description: 'When the state changed. Null exactly when the capture is not flagged',
  })
  heterogeneousAt!: Date | null;

  @ApiProperty({
    type: PartyLevelRangeResponseDto,
    nullable: true,
    description:
      "The party's level span at the capture's start. Null when no member was snapshotted before it",
  })
  partyLevelRange!: PartyLevelRangeResponseDto | null;

  @ApiProperty({
    type: String,
    example: '2.7.0',
    nullable: true,
    description:
      'Which recorder generation produced the file. Null for captures loaded before userscript 2.7.0',
  })
  userscriptVersion!: string | null;

  static from(readModel: CaptureListItemReadModel): CaptureResponseDto {
    const dto = new CaptureResponseDto();
    dto.id = readModel.id;
    dto.name = readModel.name;
    dto.kind = readModel.kind;
    dto.huntName = readModel.huntName;
    dto.startedAt = readModel.startedAt;
    dto.endedAt = readModel.endedAt;
    dto.isHeterogeneous = readModel.isHeterogeneous;
    dto.reason = readModel.reason;
    dto.heterogeneousAt = readModel.heterogeneousAt;
    dto.userscriptVersion = readModel.userscriptVersion;
    dto.partyLevelRange =
      readModel.partyLevelRange === null
        ? null
        : PartyLevelRangeResponseDto.from(readModel.partyLevelRange);
    return dto;
  }
}
