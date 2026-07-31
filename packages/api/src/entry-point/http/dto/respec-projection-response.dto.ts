import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, Min, ValidateNested } from 'class-validator';

import { SnapshotStatResponseDto } from './character-response.dto';
import { TalentRankDto } from './evaluate-talent-allocation.dto';

export class ProjectRespecDto {
  @ApiProperty({ example: 147, description: 'The character level — one talent point per level' })
  @IsInt()
  @Min(1)
  level!: number;

  @ApiProperty({ type: [TalentRankDto], description: 'The allocation held today' })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TalentRankDto)
  currentRanks!: TalentRankDto[];

  @ApiProperty({ type: [TalentRankDto], description: 'The allocation being considered' })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TalentRankDto)
  proposedRanks!: TalentRankDto[];
}

export class RespecProjectionResponseDto {
  @ApiProperty({ example: 147, description: 'Points the current build hands back when torn down' })
  pointsFreed!: number;

  @ApiProperty({ example: 152, description: 'What the proposed build costs' })
  proposedCost!: number;

  @ApiProperty({ example: 160, description: 'One point per level' })
  budget!: number;

  @ApiProperty({ example: 8, description: 'Points still unplaced once the proposal is paid for' })
  unspentAfter!: number;

  @ApiProperty({
    type: [SnapshotStatResponseDto],
    description:
      '`proposed − current`, per stat. A stat only one build holds appears with the other counted ' +
      'as zero — a stat you are losing is exactly what a respec has to show you. Negative values ' +
      'are real losses and are never clamped',
  })
  statDelta!: SnapshotStatResponseDto[];

  @ApiProperty({
    type: [String],
    example: ['atkPct', 'damageModel', 'dmg_ice'],
    description:
      'The point accounting and the stat delta are exact. What these terms *do to damage* is not ' +
      'modelled, so any delta touching them is named here rather than presented as a damage gain',
  })
  unverifiedFields!: string[];

  @ApiProperty({
    example: true,
    description: 'True whenever `unverifiedFields` is non-empty',
  })
  isUncertain!: boolean;
}
