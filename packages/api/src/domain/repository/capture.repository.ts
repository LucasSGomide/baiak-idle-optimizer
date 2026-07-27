import type { Capture } from '../aggregate/capture.aggregate';
import type { CombatEvent } from '../entity/combat-event.entity';

export const CAPTURE_REPOSITORY = Symbol('CaptureRepository');

export interface SaveCaptureResultType {
  captureId: number;
  waveCount: number;
}

/**
 * A combat event plus the two things only the loader knows: which wave it happened in, and which
 * character acted. Kept beside the entity rather than on it because `wave_id` and `character_id`
 * are surrogate keys the domain has no business holding (gotcha #3).
 */
export interface AttributedCombatEventType {
  event: CombatEvent;
  /** Position of the wave within the saved capture, in the order `Capture.waves` returned them. */
  waveIndex: number;
  characterId: number;
}

export interface CaptureRepository {
  /** The existing capture's id, or undefined — how a re-load of the same file becomes a no-op. */
  findIdBySha256(sha256: string): Promise<number | undefined>;

  /**
   * Persists the capture and all its waves in one transaction, resolving `hunt_game_key` to its
   * `hunt` row and attaching the game snapshot that was live.
   */
  save(capture: Capture): Promise<SaveCaptureResultType>;

  /**
   * Persists a capture's combat events in one transaction, resolving each `foe_name` onto its
   * `monster` row. ~34k rows per capture, so this batches — a mid-flight failure leaves none of
   * them behind.
   */
  saveCombatEvents(captureId: number, events: AttributedCombatEventType[]): Promise<number>;
}
