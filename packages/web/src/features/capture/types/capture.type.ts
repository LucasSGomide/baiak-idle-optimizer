import type {
  CaptureKind as GeneratedCaptureKind,
  CaptureResponseDto,
  HeterogeneityReason,
  PartyLevelRangeResponseDto,
} from '@/api/generated/model';

/**
 * The row renders from props, so it may not import the generated client (architecture-web.md,
 * Enforced rules 2). Aliasing the generated shapes here keeps the components typed by the contract
 * without reaching for it themselves — a contract change still fails the typecheck.
 */
export type Capture = CaptureResponseDto;
export type PartyLevelRange = PartyLevelRangeResponseDto;
export type CaptureHeterogeneityReason = HeterogeneityReason;
export type CaptureKind = GeneratedCaptureKind;
