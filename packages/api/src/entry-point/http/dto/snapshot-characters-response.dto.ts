import { ApiProperty } from '@nestjs/swagger';

/**
 * What one snapshot run did, exactly as the use case counted it. No static `from()` — the mapper in
 * `entry-point/http/mapper/` builds it (architecture-api.md, OpenAPI).
 */
export class SnapshotCharactersResponseDto {
  @ApiProperty({ example: 4, description: 'Characters the game API returned' })
  seen!: number;

  @ApiProperty({ example: 2, description: 'Snapshots written, one per build that moved' })
  inserted!: number;

  @ApiProperty({
    example: 2,
    description: 'Characters whose build hash already had a snapshot, so nothing was written',
  })
  deduplicated!: number;
}
