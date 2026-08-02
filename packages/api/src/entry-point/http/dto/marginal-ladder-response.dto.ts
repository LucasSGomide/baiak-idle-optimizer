import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, Min, ValidateNested } from 'class-validator';

import type { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { ApiPlannerObjectiveProperty } from '../decorator/api-enums.decorator';
import { SnapshotStatResponseDto } from './character-response.dto';
import { TalentRankDto } from './evaluate-talent-allocation.dto';

export class MarginalLadderRequestDto {
  @ApiProperty({ example: 147, description: 'The character level — one talent point per level' })
  @IsInt()
  @Min(1)
  level!: number;

  @ApiProperty({ example: 12, description: 'The hunt the ranking is against' })
  @IsInt()
  @Min(1)
  huntId!: number;

  @ApiPlannerObjectiveProperty()
  objective!: PlannerObjective;

  @ApiProperty({ type: [TalentRankDto], description: 'The allocation currently held' })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TalentRankDto)
  ranks!: TalentRankDto[];
}

export class MarginalLadderEntryResponseDto {
  @ApiProperty({ example: 'p_might' })
  nodeGameKey!: string;

  @ApiProperty({ example: 'Might' })
  nodeName!: string;

  @ApiProperty({ example: 4, description: 'The rank this one point would buy' })
  nextRank!: number;

  @ApiProperty({
    example: 4,
    description:
      'What this specific rank costs — `costAtRank(r+1) − costAtRank(r)`, not the node’s flat ' +
      'price. A small’s ranks get progressively more expensive',
  })
  pointCost!: number;

  @ApiProperty({
    type: [SnapshotStatResponseDto],
    description: 'What the point adds, in the same stat vector shape a snapshot flattens to',
  })
  statDelta!: SnapshotStatResponseDto[];

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 0.375,
    description:
      'The objective’s weighted stat delta per point spent. **A relative ranking, not a damage ' +
      'figure** — the base damage roll is not modelled, see `unverifiedFields`. Null when nothing ' +
      'the objective values is bought; the point is still legal and is listed last',
  })
  scorePerPoint!: number | null;
}

export class MarginalLadderResponseDto {
  @ApiPlannerObjectiveProperty()
  objective!: PlannerObjective;

  @ApiProperty({ example: 'troll-cave' })
  targetKey!: string;

  @ApiProperty({ example: 'Troll Cave' })
  targetName!: string;

  @ApiProperty({ example: 140, description: 'Points already committed by the held allocation' })
  spent!: number;

  @ApiProperty({ example: 7, description: 'Points still available — what capped the ladder' })
  budgetRemaining!: number;

  @ApiProperty({
    type: [MarginalLadderEntryResponseDto],
    description:
      'Every legal next point, best per point first. A node whose prerequisite is unmet, one at ' +
      'max rank, and one costing more than the remaining budget are absent rather than ranked low',
  })
  entries!: MarginalLadderEntryResponseDto[];

  @ApiProperty({
    type: [String],
    example: ['atkPct', 'critChance', 'damageModel'],
    description:
      'Terms the ranking leans on that are not verified against measured data. `damageModel` is ' +
      'always present: resistance weighting is proven, the base damage roll is not modelled at all',
  })
  unverifiedFields!: string[];

  @ApiProperty({
    type: [String],
    example: ['atkPct', 'dmg_holy'],
    description:
      'Terms priced from a weight measured in controlled A/B runs rather than from the ' +
      'hand-written constant. The counterpart to `unverifiedFields`, and not its complement: ' +
      '`attackSpeedPct` appears in both, because its measured weight of zero is reproducible and ' +
      'unexplained',
  })
  calibratedFields!: string[];

  @ApiProperty({
    example: true,
    description: 'True whenever `unverifiedFields` is non-empty — never present a score as dps',
  })
  isUncertain!: boolean;
}
