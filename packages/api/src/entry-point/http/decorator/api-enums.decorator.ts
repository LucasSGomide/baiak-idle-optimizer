import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

import { CaptureSegment } from '../../../domain/value-object/capture-segment.enum';
import { Element } from '../../../domain/value-object/element.enum';
import { EquipSlot } from '../../../domain/value-object/equip-slot.enum';
import { HeterogeneityReason } from '../../../domain/value-object/heterogeneity-reason.enum';
import { ImbuementTier } from '../../../domain/value-object/imbuement-tier.enum';
import { StatSource } from '../../../domain/value-object/stat-source.enum';
import { Tier } from '../../../domain/value-object/tier.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';

/**
 * Every exposed enum is wrapped exactly once, so `enumName` (gotcha #2) can never drift between
 * usage sites — DTOs use these wrappers, never a raw `@ApiProperty({ enum })`. The names match the
 * Postgres enum type names in `enums.schema.ts`, keeping one type per concept end to end.
 */

export const ApiVocationProperty = () =>
  applyDecorators(ApiProperty({ enum: Vocation, enumName: 'Vocation' }), IsEnum(Vocation));

export const ApiEquipSlotProperty = () =>
  applyDecorators(ApiProperty({ enum: EquipSlot, enumName: 'EquipSlot' }), IsEnum(EquipSlot));

export const ApiTierProperty = () =>
  applyDecorators(ApiProperty({ enum: Tier, enumName: 'Tier' }), IsEnum(Tier));

export const ApiImbuementTierProperty = () =>
  applyDecorators(
    ApiProperty({ enum: ImbuementTier, enumName: 'ImbuementTier' }),
    IsEnum(ImbuementTier),
  );

export const ApiStatSourceProperty = () =>
  applyDecorators(ApiProperty({ enum: StatSource, enumName: 'StatSource' }), IsEnum(StatSource));

export const ApiCaptureSegmentProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: CaptureSegment,
      enumName: 'CaptureSegment',
      description: 'Boss and trash are reported side by side; `all` is their sum',
    }),
    IsEnum(CaptureSegment),
  );

export const ApiElementProperty = () =>
  applyDecorators(ApiProperty({ enum: Element, enumName: 'Element' }), IsEnum(Element));

/** Nullable: a capture whose state held still carries no reason at all. */
export const ApiHeterogeneityReasonProperty = () =>
  applyDecorators(
    ApiProperty({
      enum: HeterogeneityReason,
      enumName: 'HeterogeneityReason',
      nullable: true,
      description: 'Null exactly when the capture is not flagged',
    }),
    IsEnum(HeterogeneityReason),
  );
