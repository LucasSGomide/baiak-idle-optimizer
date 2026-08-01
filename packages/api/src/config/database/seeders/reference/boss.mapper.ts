import { BOSS_RARITY_VALUES } from '../../schemas/enums.schema';
import type { SourceBoss } from '../reference-source.type';

/**
 * Turns a parsed `data/bosses.json` entry into the plain values the seeder inserts. Pure, imports no
 * table schema (gotcha #3); resolving game keys to monster ids is the seeder's job.
 *
 * `BOSS_RARITY_VALUES` is the one sanctioned import — the enum vocabulary is declared once and
 * reused rather than re-listed here (gotcha #2), the same exception `monster.mapper.ts` takes for
 * `ELEMENT_VALUES`.
 */

export type BossRarity = (typeof BOSS_RARITY_VALUES)[number];

export interface BossValues {
  /**
   * The source `bossKey`, which is also the game key of the monster the boss *is*. Unique across
   * all 96, unlike the source `id`, which differs from it on 2 — so this is the natural key.
   */
  gameKey: string;
  minLevel: number;
  rarity: BossRarity;
  /** Null on the 93 bosses the source gives no count for. */
  summonCount: number | null;
  /** Monster game keys in source order; empty on the 93 that summon nothing. */
  summons: BossSummonValues[];
}

export interface BossSummonValues {
  /** The entry's position in the source `summons` array. */
  position: number;
  monsterKey: string;
}

export function toBossValues(source: SourceBoss): BossValues {
  return {
    gameKey: source.bossKey,
    minLevel: source.minLevel,
    rarity: toBossRarity(source),
    summonCount: source.summonCount ?? null,
    summons: (source.summons ?? []).map((monsterKey, position) => ({ position, monsterKey })),
  };
}

/**
 * A rarity outside the enum means the game added a tier the schema does not know about — a hard
 * failure of the run, since silently dropping it would show the boss with the wrong badge.
 */
function toBossRarity(source: SourceBoss): BossRarity {
  const rarity = BOSS_RARITY_VALUES.find((value) => value === source.rarity);

  if (rarity === undefined) {
    throw new Error(`Boss "${source.bossKey}" has rarity "${source.rarity}", which is not a tier`);
  }

  return rarity;
}
