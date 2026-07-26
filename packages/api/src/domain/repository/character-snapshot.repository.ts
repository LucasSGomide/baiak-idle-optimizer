import type { CharacterSnapshot } from '../aggregate/character-snapshot.aggregate';
import type { StatSource } from '../value-object/stat-source.enum';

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

export interface SnapshotStatRowType {
  statKey: string;
  value: number;
  source: StatSource;
}

export interface CharacterSnapshotRepository {
  /**
   * Upserts the character by game id (name/vocation refreshed) and persists the snapshot with all
   * its children in one transaction, deduping unchanged builds by `buildHash`.
   */
  save(snapshot: CharacterSnapshot): Promise<SaveSnapshotResultType>;

  /** Replaces the snapshot's derived stat vector wholesale — re-flattening never duplicates. */
  replaceStats(snapshotId: number, stats: SnapshotStatRowType[]): Promise<void>;
}
