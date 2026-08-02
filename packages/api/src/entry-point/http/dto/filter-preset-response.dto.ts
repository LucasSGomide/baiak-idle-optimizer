import { ApiProperty } from '@nestjs/swagger';

import type { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { ApiPlannerObjectiveProperty } from '../decorator/api-enums.decorator';

export class FilterPresetResponseDto {
  @ApiProperty({
    example: 'paladin_holy',
    description: 'What to send back to rank a tree under this filter',
  })
  key!: string;

  @ApiProperty({ example: 'Holy damage' })
  name!: string;

  @ApiProperty({ example: 'Holy damage and the spell power behind it' })
  description!: string;

  @ApiPlannerObjectiveProperty()
  objective!: PlannerObjective;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'number' },
    example: { dmg_holy: 1, spellDmgPct: 0.8, atkPct: 0.6 },
    description:
      'Stat key → relative emphasis. A **selector, not a weight**: a key absent here is worth ' +
      'nothing under this filter, and a key present is worth its objective weight — measured ' +
      'calibration and target resistance included — times this multiplier. Empty for a bare objective',
  })
  emphasis!: Record<string, number>;

  @ApiProperty({
    example: false,
    description:
      'True for the five bare objectives: every stat the objective admits, narrowed by nothing',
  })
  isPassThrough!: boolean;

  @ApiProperty({
    example: true,
    description:
      'False when the filter is offered to every vocation rather than seeded for this one',
  })
  isVocationSpecific!: boolean;
}

export class FilterPresetListResponseDto {
  @ApiProperty({ type: [FilterPresetResponseDto] })
  presets!: FilterPresetResponseDto[];
}
