import type { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import type { HeterogeneityReason } from '../../domain/value-object/heterogeneity-reason.enum';

/**
 * The read side of captures: which ones exist, what they cover, and which are unsafe to compare.
 * Stored rows only — the capture file itself is never re-parsed to serve a read.
 */

export const CAPTURE_DAO = Symbol('CaptureDao');

/**
 * The party's level span at the moment the capture started, taken from each member's most recent
 * snapshot at or before `started_at`.
 *
 * A range rather than one character's state on purpose: `capture.start_snapshot_id` holds a
 * **single** snapshot — whichever party member happened to snapshot last — so it names an arbitrary
 * character, not the party. `min` equals `max` when the party is level.
 */
export interface PartyLevelRangeReadModel {
  min: number;
  max: number;
}

export interface CaptureListItemReadModel {
  id: number;
  /** The operator's label. Null when the run was never named — a label, never an identity. */
  name: string | null;
  /** What the file recorded. A `boss_run` was fought outside every hunt and names none. */
  kind: CaptureKind;
  /** Null when the capture's `joined` frame named a hunt the reference data does not know. */
  huntName: string | null;
  startedAt: Date;
  /** Null when the capture never closed — the file ends without a final frame. */
  endedAt: Date | null;
  isHeterogeneous: boolean;
  /** Null exactly when `isHeterogeneous` is false. */
  reason: HeterogeneityReason | null;
  /** When the state changed. Null exactly when `isHeterogeneous` is false. */
  heterogeneousAt: Date | null;
  /** Null when no party member has a snapshot taken at or before the capture started. */
  partyLevelRange: PartyLevelRangeReadModel | null;
  /**
   * Which recorder generation produced the file. Null for every capture loaded before userscript
   * 2.7.0, which sent no `recorder-config` frame — the common case among existing rows.
   */
  userscriptVersion: string | null;
}

/** A capture reduced to the handle the write side takes. */
export interface CaptureIdentityReadModel {
  /** The capture's natural key. Every write on the repository is keyed by this, never by the id. */
  fileSha256: string;
}

export interface CaptureDao {
  /** Every capture, newest first. */
  listCaptures(): Promise<CaptureListItemReadModel[]>;

  /**
   * The natural key behind a route's `:id`, or undefined when no capture carries it.
   *
   * The routes address a capture by its surrogate id, because that is what a listing hands the
   * front-end; the repository refuses to take one (the repository / DAO standard). This read is the
   * seam between the two, and its `undefined` is what a rename or a delete answers 404 on.
   */
  findIdentity(captureId: number): Promise<CaptureIdentityReadModel | undefined>;
}
