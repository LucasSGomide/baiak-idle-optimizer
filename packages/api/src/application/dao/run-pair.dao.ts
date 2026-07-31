import type { RunSidePropsType } from '../../domain/value-object/run-pair-comparability.vo';

/**
 * The facts that decide whether two captures are one experiment: the hunt, the game snapshot, the
 * roster, the snapshot each run started from, and every party member's level and talent ranks at
 * that snapshot.
 *
 * Deliberately **not** ordered or bracketed by `character_snapshot.captured_at`: that column is
 * overwritten whenever a build dedupes (`character-snapshot.drizzle.repository.ts`), so it can end
 * up later than the captures naming the snapshot as their start. Every join here goes through the
 * capture's own `start_snapshot_id`.
 */

export const RUN_PAIR_DAO = Symbol('RunPairDao');

export interface RunPairDao {
  /** Undefined when no capture carries that id — the use case turns that into a 404. */
  findRunSide(captureId: number): Promise<RunSidePropsType | undefined>;
}
