/**
 * The only place the game API is spoken to. Read-only by choice (ground rule 6) — this contract
 * exposes queries and nothing else; never add a method that sends state to the game.
 *
 * The parsed shapes carry the game's own identifiers (item names, node keys, numeric attribute
 * ids); resolving them onto database rows is the repository's job, not the client's.
 */

export const BAIAK_GAME_CLIENT = Symbol('BaiakGameClient');

export interface ParsedImbuement {
  /** The game's imbuement key, e.g. `vampirism`. */
  gameId: string;
  /** 1 = Basic, 2 = Intricate, 3 = Powerful. */
  tier: number;
  /** Milliseconds of hunt time remaining — decays only while hunting. */
  msRemaining: number;
}

export interface ParsedEquipmentAttribute {
  /** Joins onto `rarity_attribute.game_id`. */
  attributeGameId: number;
  level: number;
}

export interface ParsedEquipmentPiece {
  slot: string;
  /** The item's display name — the catalog's `item.game_key`. */
  itemGameKey: string;
  /** Rarity tier 0–5; the number of rolled attributes equals the tier. */
  tier: number;
  attributes: ParsedEquipmentAttribute[];
  /**
   * An empty array means "none applied", never "none possible" — `characters.list` does not report
   * slot capacity; only the item catalog's `imb.slots` does.
   */
  imbuements: ParsedImbuement[];
}

export interface ParsedCharacter {
  gameId: string;
  name: string;
  vocation: string;
  level: number;
  /** `{magic, fist, melee, distance, shielding}` — exact levels. */
  skills: Record<string, number>;
  /** `{node game key: rank}` — the live talent allocation. */
  treeRanks: Record<string, number>;
  equipment: ParsedEquipmentPiece[];
  /** Outside the build hash on purpose — repeat captures of an unchanged build dedupe. */
  volatile: {
    exp: number;
    gold: number;
    stamina: number;
  };
}

export interface BaiakGameClient {
  listCharacters(): Promise<ParsedCharacter[]>;
}
