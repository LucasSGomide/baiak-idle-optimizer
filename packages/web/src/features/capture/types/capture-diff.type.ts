import type {
  CaptureDiffResponseDto,
  CharacterDeltaResponseDto,
  DeltaResponseDto,
  SegmentDiffResponseDto,
} from '@/api/generated/model';

/**
 * The diff renders from props, so its components may not import the generated client
 * (architecture-web.md, Enforced rules 2). Aliasing the generated shapes here keeps them typed by
 * the contract without reaching for it — a contract change still fails the typecheck.
 */
export type CaptureDiff = CaptureDiffResponseDto;
export type SegmentDiff = SegmentDiffResponseDto;
export type CharacterDelta = CharacterDeltaResponseDto;
export type Delta = DeltaResponseDto;
