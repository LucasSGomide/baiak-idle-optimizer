import type { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import type { ImbuementTier } from '../../domain/value-object/imbuement-tier.enum';
import type { StatSource } from '../../domain/value-object/stat-source.enum';
import type { Tier } from '../../domain/value-object/tier.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * The read side of character state: stored snapshots only, shaped for the response. Serving reads
 * from the game API is out of the question — the panel and every later planner read what the CLI
 * captured (architecture read/write split).
 */

export const CHARACTER_DAO = Symbol('CharacterDao');

export interface SnapshotTalentReadModel {
  nodeGameKey: string;
  nodeName: string;
  rank: number;
}

export interface SnapshotEquipmentAttributeReadModel {
  attributeGameId: number;
  name: string;
  level: number;
}

export interface SnapshotImbuementReadModel {
  /** The game's imbuement key, e.g. `vampirism`. */
  imbuementGameId: string;
  tier: ImbuementTier;
  msRemaining: number;
}

export interface SnapshotEquipmentReadModel {
  slot: EquipSlot;
  itemGameKey: string;
  tier: Tier;
  attributes: SnapshotEquipmentAttributeReadModel[];
  /** Empty means "none applied" — slot capacity is unknown to this endpoint. */
  imbuements: SnapshotImbuementReadModel[];
}

export interface SnapshotStatReadModel {
  statKey: string;
  value: number;
  source: StatSource;
}

export interface CharacterSnapshotReadModel {
  /** Frozen: when this build was first seen. Capture links are resolved against it. */
  capturedAt: Date;
  /** Moves on every re-observation of the same build — how current this row is. */
  lastSeenAt: Date;
  level: number;
  skills: Record<string, number>;
  talents: SnapshotTalentReadModel[];
  equipment: SnapshotEquipmentReadModel[];
  stats: SnapshotStatReadModel[];
}

export interface CharacterReadModel {
  gameId: string;
  name: string;
  vocation: Vocation;
  /** Null when the character has never been snapshotted — it is still listed. */
  snapshot: CharacterSnapshotReadModel | null;
}

/**
 * A character as the capture loader needs it: enough to turn a `combatlog` `voc` string into a
 * `character_id`. The game forbids two characters of the same vocation in one party, which is the
 * whole reason a vocation is a sufficient identifier.
 */
export interface PartyMemberReadModel {
  characterId: number;
  name: string;
  vocation: Vocation;
}

/** A snapshot reduced to what capture linking needs: when it was taken, and what build it was. */
export interface SnapshotBracketReadModel {
  snapshotId: number;
  characterId: number;
  /** Frozen: when this build was first seen. The "before" side brackets on this. */
  capturedAt: Date;
  /** When this build was last observed. The "after" side brackets on this. */
  lastSeenAt: Date;
  buildHash: string;
}

/** The snapshots bracketing one character across a capture's window. Either side may be absent. */
export interface CharacterBracketReadModel {
  characterId: number;
  before: SnapshotBracketReadModel | undefined;
  after: SnapshotBracketReadModel | undefined;
}

export interface CharacterDao {
  listWithLatestSnapshot(): Promise<CharacterReadModel[]>;

  /** Every known character, for resolving capture actors. Reference lookup, not aggregate loading. */
  listPartyMembers(): Promise<PartyMemberReadModel[]>;

  /**
   * For every character, the latest snapshot at or before `startedAt` and the earliest at or after
   * `endedAt` — the pair whose `build_hash` decides whether the capture's state held still.
   */
  listSnapshotBrackets(startedAt: Date, endedAt: Date): Promise<CharacterBracketReadModel[]>;
}
