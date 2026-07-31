import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/**
 * Ranks travel as a list rather than a free-form `{ nodeGameKey: rank }` map: a map validates as
 * one opaque object and generates as an index signature, so neither `class-validator` nor the
 * generated client could say anything about an entry. A rejected node has to be nameable.
 */
export class TalentRankDto {
  @ApiProperty({ example: 'p_might' })
  @IsString()
  @MinLength(1)
  nodeGameKey!: string;

  @ApiProperty({
    example: 3,
    description: 'Held rank. 0 is legal and means the same as leaving the node out',
  })
  @IsInt()
  @Min(0)
  @Max(15)
  rank!: number;
}

export class EvaluateTalentAllocationDto {
  @ApiProperty({
    example: 147,
    description: 'The character level. One talent point per level is the whole budget',
  })
  @IsInt()
  @Min(1)
  level!: number;

  @ApiProperty({ type: [TalentRankDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TalentRankDto)
  ranks!: TalentRankDto[];
}
