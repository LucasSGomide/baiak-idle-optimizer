import { ApiProperty } from '@nestjs/swagger';

import type { TalentNodeKind } from '../../../domain/value-object/talent-node-kind.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import { ApiTalentNodeKindProperty, ApiVocationProperty } from '../decorator/api-enums.decorator';

export class TalentNodeEffectResponseDto {
  @ApiProperty({
    example: 'atkPct',
    description:
      '`absorb_all` and `dmg_all` are shorthand for all seven elements and are expanded when a ' +
      'stat vector is derived — they are reported here as the game states them',
  })
  effectKey!: string;

  @ApiProperty({ example: 1.5 })
  value!: number;

  @ApiProperty({
    example: true,
    description: 'True: contributes `value × rank` (smalls). False: contributes once (notables)',
  })
  isPerRank!: boolean;
}

export class TalentNodeResponseDto {
  @ApiProperty({ example: 'p_might' })
  gameKey!: string;

  @ApiProperty({ example: 'Might' })
  name!: string;

  @ApiProperty({ example: 0, description: 'Row in the tree grid — presentation only' })
  tier!: number;

  @ApiProperty({ example: 1, description: 'Column in the tree grid — presentation only' })
  col!: number;

  @ApiTalentNodeKindProperty()
  kind!: TalentNodeKind;

  @ApiProperty({
    example: 1,
    description: 'Per-rank price for a small, flat price for a notable',
  })
  cost!: number;

  @ApiProperty({ example: 10 })
  maxRank!: number;

  @ApiProperty({
    type: [String],
    example: ['p_divine_grace', 'p_crusader'],
    description:
      'ANY-of, not all-of: one ranked entry unlocks the node. The wiki claims all-of and is wrong',
  })
  requires!: string[];

  @ApiProperty({ type: [TalentNodeEffectResponseDto] })
  effects!: TalentNodeEffectResponseDto[];
}

export class TalentTreeResponseDto {
  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({
    example: 4745,
    description: 'Every node at its max rank — what a full unlock costs',
  })
  fullCost!: number;

  @ApiProperty({ type: [TalentNodeResponseDto] })
  nodes!: TalentNodeResponseDto[];
}
