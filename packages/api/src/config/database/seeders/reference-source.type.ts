/**
 * The shape of the committed extraction output the reference seeders run on — an external wire
 * format, which is what earns a `.type.ts` (naming.md).
 *
 * Re-running the Python bundle extraction is deliberately out of scope: whether extraction stays in
 * Python or is ported to TypeScript is unresolved, and both paths must produce this same shape
 * anyway. The seeders take the parsed objects below — never a file path — so swapping the source
 * later touches only this file and `reference-source.util.ts`, which reads it.
 */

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

export interface SourceBoss {
  /** Differs from `bossKey` on 2 of the 96, so it is never the natural key. */
  id: string;
  name: string;
  minLevel: number;
  /** The monster the boss is — always present in `monsters.json`. */
  bossKey: string;
  /** Monster game keys, on the 3 bosses that summon; absent on the other 93. */
  summons?: string[];
  summonCount?: number;
  rarity: string;
  /** Provenance: true where the extractor inferred the rarity rather than reading it. Not seeded. */
  rarityDerived?: boolean;
}

export interface SourceBosses extends SourceProvenance {
  bosses: SourceBoss[];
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

/**
 * One imbuement, carried verbatim from the bundle — 22 rows, not 66. The tier ladder is three
 * parallel arrays beside them, so the cross-product is the mapper's job, not the extractor's.
 */
export interface SourceImbuement {
  /**
   * The natural key, and what the character API reports as an applied imbuement's id — so
   * `<key>:<tier>` joins a seeded row to an observed one. Note `dragonhide`, not `dragon hide`:
   * the display `name` is never the key.
   */
  key: string;
  name: string;
  /** Matches an `item.imb.cats` entry exactly; the join is on the raw string. */
  cat: string;
  /** `leech-life` | `leech-mana` | `crit` | `elemdmg` | `protect` | `skill` | `speed`. */
  kind: string;
  /** Indexed by tier — `[basic, intricate, powerful]`. */
  values: number[];
  /** On `elemdmg` and `protect` only: which element is converted to, or absorbed. */
  element?: string;
  /** On `skill` only: `melee` | `distance` | `fist` | `shielding` | `magic`. */
  skill?: string;
  icons?: number[];
}

export interface SourceImbuements extends SourceProvenance {
  /** `['basic', 'intricate', 'powerful']` — parallel to every row's `values`. */
  tiers: string[];
  /** Parallel to `tiers`: 7,500 / 60,000 / 250,000 gold. */
  tier_costs: number[];
  /** Strike's crit chance, flat across every tier — the one effect `values` does not express. */
  crit_chance_bonus: number;
  /** Not a bundle field: 24h of hunt time, from `docs/knowledge-base/wiki/03-imbuements.md`. */
  duration_ms: number;
  imbuements: SourceImbuement[];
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

export interface SourceSpell {
  /**
   * The incantation, and the natural key: `cast_event.words` joins on it verbatim. Never trimmed,
   * title-cased or accent-stripped — a normalised value silently fails to join and reads as "the
   * character never cast anything".
   */
  words: string;
  name: string;
  imageId?: number;
  /** Every entry is a `Vocation` value; runes list all five. */
  vocs: string[];
  level: number;
  /** Maps onto `mana_cost`. */
  mana: number;
  /** The spell's own cooldown in ms — maps onto `cooldown_ms`. The group cooldown is derived. */
  cd: number;
  /** `heal` | `strike` | `area`. The group and its cooldown are derived from it, not carried. */
  type: string;
  effect?: number;
  healTarget?: string;
  range?: number;
  missile?: number;
  radius?: number;
  targeted?: boolean;
  chain?: number;
  echo?: number;
  promo?: boolean;
  /** Gold per cast, on the 16 runes only. Doc 07 wants it for supply cost. */
  goldCost?: number;
}

/**
 * `dmg` and `heal` are arrow functions on the bundle row, so they are absent here by construction —
 * `JSON.stringify` drops them. The damage formula belongs to roadmap 43/44.
 */
export interface SourceSpells extends SourceProvenance {
  spells: SourceSpell[];
}

export interface ReferenceSources {
  serverConfig: SourceServerConfig;
  monsters: SourceMonsters;
  hunts: SourceHunts;
  bosses: SourceBosses;
  resistConflicts: SourceResistConflicts;
  items: SourceItems;
  spells: SourceSpells;
  imbuements: SourceImbuements;
  talentTrees: SourceTalentTrees;
}
