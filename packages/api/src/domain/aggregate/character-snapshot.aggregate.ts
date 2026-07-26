import { createHash } from 'node:crypto';

import { BadRequestException } from '@nestjs/common';

import type { EquipSlot } from '../value-object/equip-slot.enum';
import type { ImbuementTier } from '../value-object/imbuement-tier.enum';
import type { Tier } from '../value-object/tier.enum';
import type { Vocation } from '../value-object/vocation.enum';

export interface SnapshotTalentType {
  /** Joins onto `talent_node.game_key`, e.g. `p_might`. */
  nodeGameKey: string;
  rank: number;
}

export interface SnapshotEquipmentAttributeType {
  /** Joins onto `rarity_attribute.game_id` — the game's own numeric id. */
  attributeGameId: number;
  level: number;
}

export interface SnapshotImbuementType {
  /** The game's imbuement key, e.g. `vampirism`. */
  imbuementGameId: string;
  tier: ImbuementTier;
  /** Hunt time remaining — volatile, deliberately outside the build hash. */
  msRemaining: number;
}

export interface SnapshotEquipmentType {
  slot: EquipSlot;
  /** Joins onto `item.game_key` — the item's display name. */
  itemGameKey: string;
  tier: Tier;
  attributes: SnapshotEquipmentAttributeType[];
  imbuements: SnapshotImbuementType[];
}

export interface SnapshotVolatileType {
  exp: number;
  gold: number;
  stamina: number;
}

export interface CharacterSnapshotPropsType {
  /** The character's id in the game — the `character.game_id` upsert key. */
  gameId: string;
  name: string;
  vocation: Vocation;
  level: number;
  capturedAt: Date;
  skills: Record<string, number>;
  volatile: SnapshotVolatileType;
  talents: SnapshotTalentType[];
  equipment: SnapshotEquipmentType[];
}

/**
 * One immutable capture of a character's build. The aggregate spans the character identity and the
 * snapshot because they are always persisted together, in one transaction.
 *
 * `buildHash` covers only the durable build — vocation, talent ranks, equipment with tiers,
 * rolled attributes and imbuement ids+tiers. `msRemaining` and everything in `volatile` stay
 * outside it, so repeat captures of an unchanged build dedupe instead of piling up.
 */
export class CharacterSnapshot {
  private hash: string | undefined;

  private constructor(private readonly props: CharacterSnapshotPropsType) {}

  static create(props: CharacterSnapshotPropsType): CharacterSnapshot {
    if (props.gameId.trim() === '') {
      throw new BadRequestException('A character snapshot needs the game character id');
    }

    if (props.name.trim() === '') {
      throw new BadRequestException('A character snapshot needs the character name');
    }

    if (!Number.isInteger(props.level) || props.level < 1) {
      throw new BadRequestException(`Invalid character level ${props.level}`);
    }

    for (const talent of props.talents) {
      if (!Number.isInteger(talent.rank) || talent.rank < 1) {
        throw new BadRequestException(
          `Invalid rank ${talent.rank} for talent node "${talent.nodeGameKey}"`,
        );
      }
    }

    return new CharacterSnapshot(props);
  }

  get gameId(): string {
    return this.props.gameId;
  }

  get name(): string {
    return this.props.name;
  }

  get vocation(): Vocation {
    return this.props.vocation;
  }

  get level(): number {
    return this.props.level;
  }

  get capturedAt(): Date {
    return this.props.capturedAt;
  }

  get skills(): Record<string, number> {
    return this.props.skills;
  }

  get volatile(): SnapshotVolatileType {
    return this.props.volatile;
  }

  get talents(): readonly SnapshotTalentType[] {
    return this.props.talents;
  }

  get equipment(): readonly SnapshotEquipmentType[] {
    return this.props.equipment;
  }

  /**
   * sha256 over the canonical build. Every list is sorted before hashing, so the hash is
   * order-independent — permuting node ranks or equipment entries yields the same value.
   */
  get buildHash(): string {
    this.hash ??= this.computeBuildHash();
    return this.hash;
  }

  private computeBuildHash(): string {
    const canonical = {
      vocation: this.props.vocation,
      talents: [...this.props.talents]
        .sort((a, b) => a.nodeGameKey.localeCompare(b.nodeGameKey))
        .map((talent) => [talent.nodeGameKey, talent.rank]),
      equipment: [...this.props.equipment]
        .sort((a, b) => a.slot.localeCompare(b.slot))
        .map((piece) => ({
          slot: piece.slot,
          item: piece.itemGameKey,
          tier: piece.tier,
          attributes: [...piece.attributes]
            .sort((a, b) => a.attributeGameId - b.attributeGameId)
            .map((attribute) => [attribute.attributeGameId, attribute.level]),
          imbuements: [...piece.imbuements]
            .sort((a, b) => a.imbuementGameId.localeCompare(b.imbuementGameId))
            .map((imbuement) => [imbuement.imbuementGameId, imbuement.tier]),
        })),
    };

    return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  }
}
