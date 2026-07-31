import { ApiProperty } from '@nestjs/swagger';

import type { TalentViolationRule } from '../../../domain/value-object/talent-violation-rule.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  ApiTalentViolationRuleProperty,
  ApiVocationProperty,
} from '../decorator/api-enums.decorator';
import { SnapshotStatResponseDto } from './character-response.dto';

export class TalentViolationResponseDto {
  @ApiTalentViolationRuleProperty()
  rule!: TalentViolationRule;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'p_zealot',
    description: 'The offending node, or null for a rule about the allocation as a whole',
  })
  nodeGameKey!: string | null;

  @ApiProperty({
    type: [String],
    example: ['p_divine_grace', 'p_crusader'],
    description:
      'For `missing_prerequisite`, every node that would satisfy it — any one is enough. Empty ' +
      'for every other rule',
  })
  prerequisiteOptions!: string[];

  @ApiProperty({
    example: 'Zealot (p_zealot) requires at least 1 rank in Divine Grace (p_divine_grace)',
  })
  message!: string;
}

/**
 * The 400 body for an illegal allocation. Every violation is listed, one entry per offending node,
 * so a caller can repair the allocation from the response alone rather than probing one fix at a
 * time.
 */
export class TalentEvaluationErrorResponseDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({ example: 'The allocation is not legal for a level 147 druid' })
  message!: string;

  @ApiProperty({ type: [TalentViolationResponseDto] })
  violations!: TalentViolationResponseDto[];
}

export class TalentEvaluationResponseDto {
  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({ example: 147 })
  level!: number;

  @ApiProperty({ example: 147, description: 'One point per level' })
  budget!: number;

  @ApiProperty({ example: 140 })
  spent!: number;

  @ApiProperty({ example: 7, description: 'Points still to place' })
  unspent!: number;

  @ApiProperty({
    type: [SnapshotStatResponseDto],
    description:
      'The same stat vector shape a character snapshot flattens to, so a planned build sits next ' +
      'to a measured run with no translation. Dense: a stat this build earns none of is present ' +
      'at zero',
  })
  stats!: SnapshotStatResponseDto[];

  @ApiProperty({
    example: 'BT1-D147-0300103000100100004022004800003000003',
    description: 'Paste into the simulator’s “Carregar de um codigo” box',
  })
  buildCode!: string;
}
