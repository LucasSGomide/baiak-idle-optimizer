import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

import type { NodeAffordability } from '../../../domain/value-object/node-affordability.enum';
import type { ScoreTier } from '../../../domain/value-object/score-tier.enum';
import type { SpecialUnratedReason } from '../../../domain/value-object/special-unrated-reason.enum';
import {
  ApiNodeAffordabilityProperty,
  ApiScoreTierProperty,
  ApiSpecialUnratedReasonProperty,
} from '../decorator/api-enums.decorator';
import { TalentRankDto } from './evaluate-talent-allocation.dto';

export class TreeScoreRequestDto {
  @ApiProperty({ example: 300, description: 'Character level — one talent point per level' })
  @IsInt()
  @Min(1)
  level!: number;

  @ApiProperty({ type: [TalentRankDto], description: 'The allocation held right now' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TalentRankDto)
  ranks!: TalentRankDto[];

  @ApiProperty({
    example: 'paladin_holy',
    description:
      'A seeded preset key or one of the five bare objectives — list them at ' +
      '`GET /talents/filters/{vocation}`',
  })
  @IsString()
  filterKey!: string;

  @ApiPropertyOptional({
    example: 45,
    description:
      'Rank against this hunt. Omit **both** target fields to rank with no target, which is the ' +
      'default: element weights go flat rather than silently favouring some hunt',
  })
  @IsOptional()
  @IsInt()
  huntId?: number;

  @ApiPropertyOptional({
    example: 812,
    description:
      'Rank against one monster — typically a hunt’s `stageBossMonsterId`. Mutually exclusive ' +
      'with `huntId`',
  })
  @IsOptional()
  @IsInt()
  monsterId?: number;
}

export class NodeScoreResponseDto {
  @ApiProperty({ example: 'p_crusader' })
  nodeGameKey!: string;

  @ApiProperty({ example: 'Crusader' })
  nodeName!: string;

  @ApiProperty({ example: 3 })
  heldRank!: number;

  @ApiProperty({
    example: 4,
    nullable: true,
    type: Number,
    description: 'The rank one more point buys. Null at max rank',
  })
  nextRank!: number | null;

  @ApiProperty({
    example: 12,
    description: '`costAtRank(r+1) − costAtRank(r)` — never the node’s flat cost',
  })
  pointCost!: number;

  @ApiProperty({
    example: 4,
    description:
      'Points to buy one rank of every prerequisite still unmet, down the cheapest ANY-of branch. ' +
      'Zero when the node is already open',
  })
  unlockCost!: number;

  @ApiProperty({ example: 16, description: '`pointCost` + `unlockCost`' })
  pathCost!: number;

  @ApiProperty({
    example: 0.42,
    nullable: true,
    type: Number,
    description:
      'Weighted value ÷ `pathCost` on the **additive (green)** scale. A relative ranking, never a ' +
      'damage figure. Null means *unrated* — the filter values this node at nothing — which is a ' +
      'different claim from a low score',
  })
  statScore!: number | null;

  @ApiScoreTierProperty()
  statTier!: ScoreTier | null;

  @ApiProperty({
    example: 0.62,
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 1,
    description:
      'How brightly to paint the node on the stat scale, `0`–`1`. A continuous companion to ' +
      '`statTier`, not a replacement: five bands are the right unit for words and the wrong one ' +
      'for colour. The curve is `min(sqrt(score / best × 1.5), 1)` — the square root keeps a tree ' +
      'with one dominant node from going uniformly black below the winner, and the ×1.5 saturates ' +
      'genuine contenders together. Null exactly when `statScore` is',
  })
  statIntensity!: number | null;

  @ApiProperty({
    example: 1.2,
    nullable: true,
    type: Number,
    description:
      'The same division on the **special (blue)** scale — a percentage gain in what the filter’s ' +
      'objective measures. **Not comparable to `statScore` and never summed with it**: nothing ' +
      'measured converts a special effect into a stat point',
  })
  specialScore!: number | null;

  @ApiScoreTierProperty()
  specialTier!: ScoreTier | null;

  @ApiProperty({
    example: 0.44,
    nullable: true,
    type: Number,
    minimum: 0,
    maximum: 1,
    description:
      '`statIntensity`’s counterpart, curved against the best score on the special scale. Null ' +
      'exactly when `specialScore` is',
  })
  specialIntensity!: number | null;

  @ApiSpecialUnratedReasonProperty()
  specialUnratedReason!: SpecialUnratedReason | null;

  @ApiNodeAffordabilityProperty()
  affordability!: NodeAffordability;
}

export class TreeScoreResponseDto {
  @ApiProperty({ example: 'paladin_holy' })
  filterKey!: string;

  @ApiProperty({ example: 'Holy damage' })
  filterName!: string;

  @ApiProperty({ example: 'No target', description: 'The hunt or monster ranked against' })
  targetName!: string;

  @ApiProperty({ example: 128, description: 'Points spent by the held allocation' })
  spent!: number;

  @ApiProperty({ example: 172, description: 'Points left to spend at this level' })
  budgetRemaining!: number;

  @ApiProperty({
    type: [NodeScoreResponseDto],
    description: 'Every node of the tree, in tree order',
  })
  nodes!: NodeScoreResponseDto[];

  @ApiProperty({
    type: [String],
    example: ['damageModel', 'atkPct'],
    description: 'Everything the ranking leans on that no measurement backs',
  })
  unverifiedFields!: string[];

  @ApiProperty({
    type: [String],
    example: ['atkPct', 'dmg_holy'],
    description: 'Stat keys priced from a measured weight rather than the hand-written constant',
  })
  calibratedFields!: string[];
}
