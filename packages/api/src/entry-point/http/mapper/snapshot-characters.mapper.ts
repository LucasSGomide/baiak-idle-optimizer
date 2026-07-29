import type { SnapshotCharactersResultType } from '../../../application/write/snapshot-characters.use-case';
import { SnapshotCharactersResponseDto } from '../dto/snapshot-characters-response.dto';

/**
 * Use case result → response DTO, in `entry-point/http/mapper/` rather than a static `from()` on the
 * DTO (architecture-api.md, OpenAPI). The counts cross unchanged — nothing is derived here.
 */
export function toSnapshotCharactersResponse(
  result: SnapshotCharactersResultType,
): SnapshotCharactersResponseDto {
  const dto = new SnapshotCharactersResponseDto();
  dto.seen = result.seen;
  dto.inserted = result.inserted;
  dto.deduplicated = result.deduplicated;

  return dto;
}
