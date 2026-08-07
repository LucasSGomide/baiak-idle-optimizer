import type { Capture } from '../aggregate/capture.aggregate';

export const CAPTURE_REPOSITORY = Symbol('CaptureRepository');

/**
 * The write side of a capture. Its whole API is the aggregate: no surrogate id ever crosses this
 * boundary inward, which is what keeps wave indexes, character ids and row shapes out of the
 * caller (gotcha #3). The read side is `application/dao/capture.dao.ts`, which returns read models
 * and never an aggregate.
 */
export interface CaptureRepository {
  /**
   * The capture already loaded from this file, or undefined. The sha256 is the natural key, so this
   * is how a re-load becomes a no-op before spending a pass over 37 MB.
   */
  findBySha256(sha256: string): Promise<Capture | undefined>;

  /**
   * Persists the whole aggregate in **one transaction** — capture, waves, combat events, roster,
   * snapshot links and the four `fx` tables commit together or not at all.
   *
   * Resolving what the aggregate carries onto rows is this layer's job: `huntGameKey` or `huntName`
   * onto a `hunt` row, each event's vocation and each resolved member onto a `character` row, and
   * `foeName` onto a `monster` row. A character or monster name with no reference row keeps its text
   * and leaves the FK null — data drift is not a load failure. **The hunt is the exception**: it
   * resolves or the save is rejected, because a null hunt makes the whole capture unattributable
   * (roadmap 21).
   *
   * **It also materializes `wave_stat` and `capture_stat`, inside the same transaction.** The
   * rollups are not separate calls on purpose: a capture whose events committed without its stats
   * would read as empty. `wave_stat` is a set-based aggregate over the combat event rows just
   * written; `capture_stat` rolls up from `wave_stat` after the `yield_event` rows exist, because
   * that is where its `xp` and `gold` come from. Rows and numbers become visible together.
   *
   * Combat events batch (~34k rows per capture); a mid-flight failure leaves none of them behind.
   *
   * Returns the same aggregate, now carrying the stored row's `id`. Row counts are the caller's to
   * derive from what it built — a repository returns aggregates and value objects, never a tally.
   */
  save(capture: Capture): Promise<Capture>;

  /**
   * Re-derives an already-loaded capture from the same file: every row the loader computes is
   * replaced, in one transaction, and the capture keeps its identity.
   *
   * **`id`, `name`, `start_snapshot_id` and `end_snapshot_id` survive untouched.** Those are the
   * irreplaceable half — a capture name is supplied at load time and stored nowhere else, and a
   * snapshot link points at a point-in-time pull nothing can retake (CLAUDE.md). Losing one to fix
   * an event count would be a bad trade, so the row is updated, never deleted and re-inserted.
   *
   * Everything derived goes and comes back: waves and, by cascade, every combat, `fx` and
   * `wave_stat` row under them, plus `capture_member` and `capture_stat`. **The two rollups are
   * rebuilt in the same transaction as the events**, exactly as `save` does — they exist so no
   * report re-aggregates `combat_event`, and a re-load that left them stale would make the report
   * and the events disagree, which is the one thing that pair exists to prevent.
   *
   * Undefined when nothing carries that sha256 — the caller decides whether that is a 404.
   * Otherwise the same aggregate, carrying the id of the row it re-derived.
   */
  reload(capture: Capture): Promise<Capture | undefined>;

  /**
   * Sets the capture's label, or clears it with `null`. Returns the renamed row's id, and throws
   * `NotFoundException` when nothing carries that sha256 — a rename that matched nothing is a
   * caller error, not a value to branch on.
   *
   * Keyed by the natural key, like `findBySha256` and unlike the route that leads here: no
   * surrogate id crosses this boundary inward (the repository / DAO standard). Resolving the
   * route's id to a sha256 is a read, and reads are the DAO's.
   *
   * A targeted update rather than a load-and-`save()`: the aggregate spans ~34k combat events, and
   * reading and rewriting all of them to change one text column would be pure cost. The name is a
   * label the row owns on its own — no wave, event or rollup derives from it.
   */
  rename(fileSha256: string, name: string | null): Promise<{ id: number }>;

  /**
   * Removes the capture and, by the cascades already declared on every child, its waves, combat
   * events, `fx` rows, roster and rollups. Returns the deleted row's id, and throws
   * `NotFoundException` when nothing carries that sha256.
   *
   * **Hard delete, not a soft-delete flag** (roadmap 34's resolved blocker): a flag would have to be
   * filtered on in every aggregate and every listing forever, and forgetting it once silently
   * corrupts a number.
   *
   * `character_snapshot` rows are left alone. A snapshot is deduplicated on `build_hash` and shared
   * — it records a build, not a run, and other captures bracket against it.
   *
   * No aggregate is loaded first: the children go by cascade, so reading them to delete them would
   * buy nothing.
   */
  deleteBySha256(fileSha256: string): Promise<{ id: number }>;
}
