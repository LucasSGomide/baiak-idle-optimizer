import { ApiProperty } from '@nestjs/swagger';

import type { Element } from '../../../domain/value-object/element.enum';
import type { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import type { TargetContextKind } from '../../../domain/value-object/target-context-kind.enum';
import type { TargetVariant } from '../../../domain/value-object/target-variant.enum';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import {
  ApiElementProperty,
  ApiPlannerObjectiveArrayProperty,
  ApiTargetContextKindProperty,
  ApiTargetVariantArrayProperty,
  ApiVocationProperty,
} from '../decorator/api-enums.decorator';

/**
 * Nullable numbers state their `type` (gotcha #7): `nullable: true` alone makes Nest emit
 * `"type": "object"` and Orval turns that into an index signature on the web side.
 */
const NULLABLE_NUMBER = { type: Number, nullable: true } as const;

/**
 * A profile is a list, not a map: it keeps `Element` an enum in the generated client and keeps the
 * seven-element set visible as data rather than as seven ad-hoc properties.
 */
export class ElementValueResponseDto {
  @ApiElementProperty()
  element!: Element;

  @ApiProperty({
    example: 20,
    description: 'Positive is resistant, negative is vulnerable — never clamped to zero',
  })
  value!: number;
}

export class TargetConstraintsResponseDto {
  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({ example: 100 })
  level!: number;

  @ApiProperty({
    type: [String],
    description: 'Game keys of the items a gear planner may pick from. Empty until one asks for it',
    example: [],
  })
  ownedItemKeys!: string[];
}

export class TargetContextResponseDto {
  @ApiTargetContextKindProperty()
  kind!: TargetContextKind;

  @ApiProperty({ example: 'troll-cave' })
  targetKey!: string;

  @ApiProperty({ example: 'Troll Cave' })
  targetName!: string;

  @ApiProperty({ type: [ElementValueResponseDto] })
  resistances!: ElementValueResponseDto[];

  @ApiProperty({ example: 200, description: 'HP after the server’s variant multiplier' })
  effectiveHp!: number;

  @ApiProperty({
    type: [ElementValueResponseDto],
    description:
      'Shares of the damage the target deals, summing to 1 — or all zero if it deals none',
  })
  incomingDamageMix!: ElementValueResponseDto[];

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 8800,
    description: 'Null when nothing derives it — the field is then named in `unverifiedFields`',
  })
  expectedFightDurationMs!: number | null;

  @ApiProperty({ example: 4, description: '`maxAlive` for a hunt, 1 for a single creature' })
  monsterCount!: number;

  @ApiProperty({ ...NULLABLE_NUMBER, example: 2200, description: 'Milliseconds between respawns' })
  spawnCadenceMs!: number | null;

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: 1636.36,
    description:
      'The ceiling the spawn cadence imposes, however fast the party kills. Null with no cadence',
  })
  maxKillsPerHour!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Null when the hunt declares no stage boss — never a guessed one',
  })
  stageBossKey!: string | null;

  @ApiProperty({ type: TargetConstraintsResponseDto })
  constraints!: TargetConstraintsResponseDto;

  @ApiProperty({
    example: false,
    description: 'True exactly when `unverifiedFields` is non-empty',
  })
  isUncertain!: boolean;

  @ApiProperty({
    type: [String],
    description:
      'Fields carrying a number no data source has confirmed. Rendering one as measured is a bug',
    example: ['effectiveHp', 'incomingDamageMix'],
  })
  unverifiedFields!: string[];

  @ApiProperty({ example: 1, description: 'The game snapshot the numbers were derived from' })
  snapshotId!: number;

  @ApiProperty({
    example: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    description: 'Stable over the whole context — the key a planner result is cacheable under',
  })
  hash!: string;
}

export class TargetOptionResponseDto {
  @ApiProperty({ example: 1 })
  huntId!: number;

  @ApiProperty({ example: 'troll-cave' })
  huntKey!: string;

  @ApiProperty({ example: 'Troll Cave' })
  huntName!: string;

  @ApiProperty({ example: 1 })
  minLevel!: number;

  @ApiProperty({
    ...NULLABLE_NUMBER,
    example: null,
    description: 'The hunt’s stage boss, when it declares one — 18 of 60 do not',
  })
  stageBossMonsterId!: number | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  stageBossName!: string | null;
}

/**
 * Everything the context picker needs, so a new hunt or a new objective appears without a
 * front-end change.
 */
export class TargetCatalogResponseDto {
  @ApiProperty({ type: [TargetOptionResponseDto] })
  targets!: TargetOptionResponseDto[];

  @ApiTargetVariantArrayProperty()
  variants!: TargetVariant[];

  @ApiPlannerObjectiveArrayProperty()
  objectives!: PlannerObjective[];
}
