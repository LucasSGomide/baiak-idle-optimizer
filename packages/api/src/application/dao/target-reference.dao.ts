import type { Element } from '../../domain/value-object/element.enum';

/**
 * The reference data a target context is derived from — a monster with its seven resist rows, a
 * hunt with its ordered spawn pool, and the snapshot's variant multipliers.
 *
 * Read-only by construction: contexts are derived, never stored, so nothing here has a write side
 * and no repository grows a bespoke shape to serve it (non-negotiable 7).
 */

export const TARGET_REFERENCE_DAO = Symbol('TargetReferenceDao');

export interface MonsterResistReadModel {
  element: Element;
  value: number;
}

/**
 * One entry of the monster's `abilities` blob. `element` stays a plain string because the source
 * also declares `healing`, which is not a damage element — the domain drops it.
 */
export interface MonsterAbilityReadModel {
  element: string;
  min: number;
  max: number;
  chance: number;
  intervalMs: number;
}

export interface MonsterReadModel {
  monsterId: number;
  gameKey: string;
  name: string;
  hp: number;
  exp: number;
  dmgMin: number | null;
  dmgMax: number | null;
  abilities: MonsterAbilityReadModel[];
  /** Exactly seven rows — the element set is closed and `monster_resist` enforces it. */
  resists: MonsterResistReadModel[];
}

export interface HuntMonsterReadModel {
  /** Source order of the hunt's `monsters` array. */
  position: number;
  /** Null means "no explicit weight" — only one hunt carries them; the rest spawn uniformly. */
  weight: number | null;
  monster: MonsterReadModel;
}

export interface HuntReadModel {
  huntId: number;
  gameKey: string;
  name: string;
  minLevel: number;
  maxAlive: number | null;
  spawnMs: number | null;
  /**
   * Null by design: 18 of 60 hunts declare no stage boss. `glooth-cave` is the awkward one — it
   * spawns `Glooth Bandit Boss` without declaring a `bossKey`, and the rule for deriving an
   * unnamed boss is unconfirmed (doc 12), so an undeclared boss stays absent rather than guessed.
   */
  bossMonsterId: number | null;
  bossGameKey: string | null;
  bossName: string | null;
  monsters: HuntMonsterReadModel[];
}

export interface SnapshotMultipliersReadModel {
  snapshotId: number;
  /** `adminConfig.monsterMult` verbatim — the domain parses it, the DAO does not reshape it. */
  monsterMult: unknown;
}

export interface TargetListItemReadModel {
  huntId: number;
  huntKey: string;
  huntName: string;
  minLevel: number;
  /** The hunt's stage boss, when it declares one. */
  stageBossMonsterId: number | null;
  stageBossName: string | null;
}

export interface TargetReferenceDao {
  findMonster(monsterId: number): Promise<MonsterReadModel | undefined>;
  findHunt(huntId: number): Promise<HuntReadModel | undefined>;
  /** The newest snapshot's multipliers — what the server is running with today. */
  findLatestMultipliers(): Promise<SnapshotMultipliersReadModel | undefined>;
  listTargets(): Promise<TargetListItemReadModel[]>;
}
