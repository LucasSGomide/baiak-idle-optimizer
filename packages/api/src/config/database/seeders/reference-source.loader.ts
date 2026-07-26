import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Reads the committed extraction output the reference seeders run on.
 *
 * Re-running the Python bundle extraction is deliberately out of scope: whether extraction stays in
 * Python or is ported to TypeScript is unresolved, and both paths must produce this same shape
 * anyway. The seeders take the parsed objects below — never a file path — so swapping the source
 * later touches only this module.
 */

/** `packages/api/{src,dist}/config/database/seeders` → the repository root. */
const REPOSITORY_ROOT = resolve(__dirname, '../../../../../..');
const DATA_ROOT = resolve(REPOSITORY_ROOT, 'data');
const NODES_PATH = resolve(REPOSITORY_ROOT, '.claude/skills/tibia-idle-build/scripts/nodes.json');

/** The extractor stamps every payload it writes with where it came from and when. */
export interface SourceProvenance {
  _source?: string;
  _fetched?: string;
}

export interface SourceServerConfig extends SourceProvenance {
  /** Stored verbatim in `game_snapshot.monster_mult` — the extractor writes a flat, dotted key. */
  'adminConfig.monsterMult': unknown;
  /** Stored verbatim in `game_snapshot.active_events`. */
  'adminConfig.events': unknown;
}

export interface SourceLootEntry {
  name: string;
  chance: number;
  max?: number;
}

export interface SourceMonster {
  name: string;
  hp: number;
  exp: number;
  armor?: number;
  speed?: number;
  size?: number;
  /** `[min, max]` — maps onto `dmg_min` / `dmg_max`. */
  dmg?: [number, number];
  ranged?: boolean;
  missile?: number;
  hitEffect?: number;
  lookType?: number;
  lookTypeEx?: number;
  color?: string;
  outfit?: unknown;
  abilities?: unknown;
  /** Already the merged `BASE` + `OVERRIDE` result — the seeder writes it as-is. */
  resist?: Record<string, number>;
  loot?: SourceLootEntry[];
}

export interface SourceMonsters extends SourceProvenance {
  monsters: Record<string, SourceMonster>;
}

export interface SourceHunt {
  id: string;
  name: string;
  minLevel: number;
  monsters: string[];
  /** Parallel to `monsters`; only one hunt carries it, everywhere else the spawn is uniform. */
  weights?: number[];
  maxAlive?: number;
  spawnMs?: number;
  bossKey?: string;
}

export interface SourceHunts extends SourceProvenance {
  hunts: SourceHunt[];
}

/** The `BASE` resistances the `OVERRIDE` merge dropped — seeded as an audit trail. */
export interface SourceResistConflict {
  monster: string;
  dropped_from_base: Record<string, number>;
}

export interface SourceResistConflicts extends SourceProvenance {
  conflicts: SourceResistConflict[];
}

export interface SourceItem {
  value?: number;
  color?: string;
  abbr?: string;
  goldCost?: number;
  slot?: string;
  vocs?: string[];
  level?: number;
  atk?: number;
  def?: number;
  wt?: string;
  twoHanded?: boolean;
  range?: number;
  ammoType?: string;
  quiver?: boolean;
  stackable?: boolean;
  charges?: number;
  durationSec?: number;
  breakChance?: number;
  hitChance?: number;
  maxHitChance?: number;
  manaShot?: number;
  moveSpeed?: number;
  reflect?: number;
  cleave?: number;
  chain?: number;
  area?: number;
  missile?: number;
  hitEffect?: number;
  wandMin?: number;
  wandMax?: number;
  perfectShotDmg?: number;
  perfectShotRange?: number;
  hpRegen?: number;
  mpRegen?: number;
  manaShield?: boolean;
  mShieldFlat?: number;
  mShieldPct?: number;
  elementalBond?: string;
  imb?: { slots?: number; cats?: string[] };
  absorb?: Record<string, number>;
  skills?: Record<string, number>;
  bonus?: Record<string, number>;
  element?: Record<string, number | string>;
  augments?: unknown[];
}

export interface SourceItems extends SourceProvenance {
  items: Record<string, SourceItem>;
}

export interface SourceTalentNode {
  name: string;
  tier: number;
  col: number;
  kind: string;
  cost: number;
  /** Maps onto `max_rank`. */
  max: number;
  /** Sibling node game keys, stored as text rather than FKs. */
  req?: string[];
  per_rank?: Record<string, number>;
  desc?: string;
  special?: unknown;
}

export interface SourceTalentTree {
  name: string;
  full_tree_cost: number;
  nodes: Record<string, SourceTalentNode>;
}

/** Keyed by vocation letter — `K P S D M`, mapped onto the `Vocation` enum at ingest. */
export type SourceTalentTrees = SourceProvenance & Record<string, unknown>;

export interface ReferenceSources {
  serverConfig: SourceServerConfig;
  monsters: SourceMonsters;
  hunts: SourceHunts;
  resistConflicts: SourceResistConflicts;
  items: SourceItems;
  talentTrees: SourceTalentTrees;
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadReferenceSources(): ReferenceSources {
  return {
    serverConfig: readJson<SourceServerConfig>(resolve(DATA_ROOT, 'server-config.json')),
    monsters: readJson<SourceMonsters>(resolve(DATA_ROOT, 'monsters.json')),
    hunts: readJson<SourceHunts>(resolve(DATA_ROOT, 'hunts.json')),
    resistConflicts: readJson<SourceResistConflicts>(
      resolve(DATA_ROOT, 'resist-table-conflicts.json'),
    ),
    items: readJson<SourceItems>(resolve(DATA_ROOT, 'items.json')),
    talentTrees: readJson<SourceTalentTrees>(NODES_PATH),
  };
}
