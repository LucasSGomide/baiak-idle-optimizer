import type { Capture } from '../aggregate/capture.aggregate';

export const CAPTURE_REPOSITORY = Symbol('CaptureRepository');

export interface SaveCaptureResultType {
  captureId: number;
  waveCount: number;
}

export interface CaptureRepository {
  /** The existing capture's id, or undefined — how a re-load of the same file becomes a no-op. */
  findIdBySha256(sha256: string): Promise<number | undefined>;

  /**
   * Persists the capture and all its waves in one transaction, resolving `hunt_game_key` to its
   * `hunt` row and attaching the game snapshot that was live.
   */
  save(capture: Capture): Promise<SaveCaptureResultType>;
}
