import type {
  RecordingCloseType,
  RecordingWindowType,
} from '../../../application/port/recording-window.port';
import { RecordingClosedResponseDto } from '../dto/recording-closed-response.dto';
import { RecordingStatusResponseDto } from '../dto/recording-status-response.dto';

/**
 * Window → response DTO, in `entry-point/http/mapper/` rather than a static `from()` on the DTO
 * (architecture-api.md, OpenAPI).
 *
 * `secondsLeft` is derived here, once, so the widget never subtracts two clocks it does not share
 * (non-negotiable 9 — the front-end is dumb).
 */
export function toRecordingStatusResponse(
  window: RecordingWindowType | undefined,
  now: Date = new Date(),
): RecordingStatusResponseDto {
  const dto = new RecordingStatusResponseDto();

  if (window === undefined) {
    dto.recording = false;
    dto.uuid = null;
    dto.startedAt = null;
    dto.expiresAt = null;
    dto.secondsLeft = null;

    return dto;
  }

  dto.recording = true;
  dto.uuid = window.uuid;
  dto.startedAt = window.startedAt.toISOString();
  dto.expiresAt = window.expiresAt.toISOString();
  // Floored at zero: a window whose deadline has passed but whose timer has not run yet must not
  // report a negative countdown.
  dto.secondsLeft = Math.max(0, Math.ceil((window.expiresAt.getTime() - now.getTime()) / 1_000));

  return dto;
}

export function toRecordingClosedResponse(result: RecordingCloseType): RecordingClosedResponseDto {
  const dto = new RecordingClosedResponseDto();
  dto.uuid = result.uuid;
  dto.captureId = result.captureId ?? null;
  dto.waveCount = result.waveCount;
  dto.combatEventCount = result.combatEventCount;
  dto.skippedLines = result.skippedLines;
  dto.droppedEvents = result.droppedEvents;
  dto.alreadyLoaded = result.alreadyLoaded;

  return dto;
}
