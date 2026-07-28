import type {
  CaptureDiffType,
  CharacterDeltaType,
  DeltaType,
  SegmentDiffType,
} from '../../../application/read/diff-captures.use-case';
import {
  CaptureDiffResponseDto,
  CharacterDeltaResponseDto,
  DeltaResponseDto,
  SegmentDiffResponseDto,
} from '../dto/capture-diff-response.dto';

/**
 * Domain read → response DTO, in `entry-point/http/mapper/` rather than a static `from()` on the
 * DTO (architecture-api.md, OpenAPI).
 */

function toDelta(delta: DeltaType): DeltaResponseDto {
  const dto = new DeltaResponseDto();
  dto.before = delta.before;
  dto.after = delta.after;
  dto.delta = delta.delta;

  return dto;
}

function toCharacterDelta(character: CharacterDeltaType): CharacterDeltaResponseDto {
  const dto = new CharacterDeltaResponseDto();
  dto.characterId = character.characterId;
  dto.name = character.name;
  dto.presence = character.presence;
  dto.damageShare = toDelta(character.damageShare);
  dto.critRate = toDelta(character.critRate);
  dto.healShare = toDelta(character.healShare);
  dto.damagePerHour = toDelta(character.damagePerHour);

  return dto;
}

function toSegmentDiff(segment: SegmentDiffType): SegmentDiffResponseDto {
  const dto = new SegmentDiffResponseDto();
  dto.segment = segment.segment;
  dto.xpPerHour = toDelta(segment.xpPerHour);
  dto.goldPerHour = toDelta(segment.goldPerHour);
  dto.characters = segment.characters.map(toCharacterDelta);

  return dto;
}

export function toCaptureDiffResponse(diff: CaptureDiffType): CaptureDiffResponseDto {
  const dto = new CaptureDiffResponseDto();
  dto.beforeId = diff.beforeId;
  dto.afterId = diff.afterId;
  dto.warnings = diff.warnings;
  dto.critRateIsDisputed = diff.critRateIsDisputed;
  dto.segments = diff.segments.map(toSegmentDiff);

  return dto;
}
