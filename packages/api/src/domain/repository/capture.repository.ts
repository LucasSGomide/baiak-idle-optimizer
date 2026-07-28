import type { Capture } from '../aggregate/capture.aggregate';
import type { CombatEvent } from '../entity/combat-event.entity';
import type { AttackTick, CastEvent, LevelupEvent, YieldEvent } from '../entity/fx-event.entity';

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
  /**
   * The healed party member, for `healOther` only — undefined everywhere else, and undefined when
   * the entry names somebody outside the roster. It is what makes `healing_received` computable.
   */
  targetCharacterId: number | undefined;
}

/** The snapshot links and heterogeneity verdict for one capture. */
export interface CaptureSnapshotLinksType {
  startSnapshotId: number | null;
  endSnapshotId: number | null;
  isHeterogeneous: boolean;
  reason: string | null;
  heterogeneousAt: Date | null;
}

/** A derived roster row: the game's member index mapped onto a character, with its evidence. */
export interface CaptureMemberType {
  memberId: number;
  characterId: number;
  resolvedBy: string;
  voteCount: number;
}

/**
 * The four `fx`-derived event kinds, each already attributed to a wave. `characterId` is optional
 * throughout: a member no roster signal resolved keeps a null actor rather than a guess.
 */
export interface AttributedFxEventsType {
  casts: { event: CastEvent; waveIndex: number; characterId: number | undefined }[];
  attackTicks: { event: AttackTick; waveIndex: number; characterId: number | undefined }[];
  yields: { event: YieldEvent; waveIndex: number }[];
  levelups: { event: LevelupEvent; waveIndex: number; characterId: number | undefined }[];
}

export interface SaveFxEventsResultType {
  castCount: number;
  attackTickCount: number;
  yieldCount: number;
  levelupCount: number;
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
   *
   * **It also materializes `wave_stat` from those rows, in the same transaction.** The rollup is
   * not a separate call on purpose: a capture whose events are committed without its stats would
   * be a capture that reads as empty, and the two can only be made atomic by sharing this
   * transaction. It is a set-based aggregate over the rows just written, never a second pass in
   * TypeScript.
   */
  saveCombatEvents(captureId: number, events: AttributedCombatEventType[]): Promise<number>;

  /**
   * Populates the snapshot FKs task 01 left nullable and the heterogeneity flag. Separate from
   * `save` because the links are decided after the capture's window is known.
   */
  linkSnapshots(captureId: number, links: CaptureSnapshotLinksType): Promise<void>;

  /** Persists the derived party roster. Members no signal resolved are simply not passed in. */
  saveMembers(captureId: number, members: CaptureMemberType[]): Promise<number>;

  /**
   * Persists the four `fx`-derived event tables in one transaction.
   *
   * **It also materializes `capture_stat` from `wave_stat`, in the same transaction.** This is the
   * load's last write, and the only point where the capture-level rollup can see the `yield_event`
   * rows its `xp` and `gold` come from. Same reasoning as `saveCombatEvents`: the numbers and the
   * rows they summarise become visible together or not at all.
   */
  saveFxEvents(captureId: number, events: AttributedFxEventsType): Promise<SaveFxEventsResultType>;
}
