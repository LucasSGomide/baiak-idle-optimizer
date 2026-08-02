import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

import { BUILD_CODE_FORMAT } from '../../../domain/value-object/build-code.vo';
import type { Vocation } from '../../../domain/value-object/vocation.enum';
import { ApiVocationProperty } from '../decorator/api-enums.decorator';
import { TalentRankDto } from './evaluate-talent-allocation.dto';

export class ImportBuildCodeDto {
  @ApiProperty({
    example: 'BT1-P183-A3040000500000000000000000000000000000003',
    description: `The exported code. Format: \`${BUILD_CODE_FORMAT}\`. No vocation path parameter — the code carries its own`,
  })
  @IsString()
  @MinLength(6)
  // One hex digit per node caps any real code well under this; the bound is there so a malformed
  // megabyte of text is rejected before it reaches the parser.
  @MaxLength(512)
  code!: string;
}

export class ImportedBuildResponseDto {
  @ApiVocationProperty()
  vocation!: Vocation;

  @ApiProperty({
    example: '183',
    description:
      'The level the code carries, as a string — `F` means "all points unlocked", which is not a ' +
      'number and must not be coerced into one',
  })
  level!: string;

  @ApiProperty({
    example: 183,
    description:
      'What that level affords. For `F` it is the tree’s full-unlock cost, which only the tree knows',
  })
  budget!: number;

  @ApiProperty({
    type: [TalentRankDto],
    description: 'The decoded allocation, ready to send straight back to evaluation or scoring',
  })
  ranks!: TalentRankDto[];
}
