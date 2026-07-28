import type { CharacterSnapshot } from '../aggregate/character-snapshot.aggregate';

export const CHARACTER_SNAPSHOT_REPOSITORY = Symbol('CharacterSnapshotRepository');

export interface SaveSnapshotResultType {
  characterId: number;
  snapshotId: number;
  /**
   * True when the character's most recent snapshot already carried this build hash — no new row
   * was inserted; the existing row's volatile fields and imbuement `ms_remaining` were refreshed.
   */
  deduplicated: boolean;
}

/**
 * The write side of a character snapshot. Its whole API is the aggregate — the read side is
 * `application/dao/character.dao.ts`, which returns read models and never an aggregate.
 */
export interface CharacterSnapshotRepository {
  /**
   * Upserts the character by game id (name/vocation refreshed) and persists the snapshot with all
   * its children **and its derived stat vector** in one transaction, deduping unchanged builds by
   * `buildHash`.
   *
   * The stat vector is replaced wholesale rather than merged, so re-flattening never duplicates.
   * On the dedupe path nothing is inserted: the existing row's volatile fields and imbuement
   * `ms_remaining` are refreshed and its one stat vector is left alone.
   */
  save(snapshot: CharacterSnapshot): Promise<SaveSnapshotResultType>;
}
