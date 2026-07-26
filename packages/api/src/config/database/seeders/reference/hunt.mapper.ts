import type { SourceHunt } from '../reference-source.loader';

/**
 * Turns a parsed `data/hunts.json` entry into the plain values the seeder inserts. Pure, imports no
 * table schema (gotcha #3); resolving game keys to monster ids is the seeder's job.
 */

export interface HuntMonsterValues {
  /** The entry's position in the source `monsters` array — `weights` is parallel to it. */
  position: number;
  monsterKey: string;
  /** Null everywhere but `giant-spider`; a null weight means the spawn is uniform. */
  weight: number | null;
}

export interface HuntValues {
  gameKey: string;
  name: string;
  minLevel: number;
  maxAlive: number | null;
  spawnMs: number | null;
  /** The stage boss's monster game key, when the source names one (42 of 60 hunts). */
  bossKey: string | null;
  monsters: HuntMonsterValues[];
}

export function toHuntValues(source: SourceHunt): HuntValues {
  return {
    gameKey: source.id,
    name: source.name,
    minLevel: source.minLevel,
    maxAlive: source.maxAlive ?? null,
    spawnMs: source.spawnMs ?? null,
    bossKey: source.bossKey ?? null,
    monsters: source.monsters.map((monsterKey, position) => ({
      position,
      monsterKey,
      weight: source.weights?.[position] ?? null,
    })),
  };
}
