import type {
  CaptureReportResponseDto,
  CaptureSegment,
  ReportCharacterResponseDto,
  ReportElementResponseDto,
  ReportSegmentResponseDto,
} from '@/api/generated/model';

/**
 * Same reasoning as `capture.type.ts`: the panels render from props and may not import the
 * generated client themselves (architecture-web.md, Enforced rules 2). Aliasing the contract here
 * keeps them typed by it, so an API change fails the typecheck instead of the tests.
 */
export type CaptureReport = CaptureReportResponseDto;
export type ReportSegment = ReportSegmentResponseDto;
export type ReportCharacter = ReportCharacterResponseDto;
export type ReportElement = ReportElementResponseDto;
export type ReportSegmentName = CaptureSegment;
