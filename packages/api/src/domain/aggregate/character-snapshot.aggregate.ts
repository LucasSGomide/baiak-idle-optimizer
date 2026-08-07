import { createHash } from 'node:crypto';

import { BadRequestException } from '@nestjs/common';

import type { EquipSlot } from '../value-object/equip-slot.enum';
import type { ImbuementTier } from '../value-object/imbuement-tier.enum';
import { statKeyForAttributeGameId } from '../value-object/rarity-attribute-stat-key.vo';
import { StatSource } from '../value-object/stat-source.enum';
import {
  expandEffectKey,
  StatVector,
  type StatEntryType,
  type TalentEffectType,
} from '../value-object/stat-vector.vo';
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
 * The reference values flattening multiplies against. Handed in by the caller: the aggregate never
 * reaches for a DAO, and these are read models the application layer owns.
 */
export interface StatReferenceValuesType {
  talentEffects: TalentEffectType[];
  rarityAttributes: { gameId: number; name: string; perLevel: number }[];
  /** Keyed `<gameId>:<tier>` — the row is the tier, so no tier arithmetic happens downstream. */
  imbuementEffects: {
    gameKey: string;
    effectKey: string;
    value: number;
    bonusEffectKey: string | null;
    bonusValue: number | null;
  }[];
  itemBaseStats: { itemGameKey: string; statKey: string; value: number }[];
}

/** What flattening could not account for, for the caller to log in one line. */
export interface FlattenReportType {
  /** Rarity attributes the reference bundle does not know — skipped, never guessed. */
  unknownAttributeGameIds: number[];
  /**
   * Rarity attributes the reference bundle knows but the stat-key map does not. A distinct failure
   * from the above: the row exists, its key is the thing missing, and the fix is a map entry.
   */
  unmappedAttributeGameIds: number[];
  /** Applied imbuements the reference bundle does not know — `<gameId>:<tier>`, skipped. */
  unknownImbuementGameKeys: string[];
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
  private flattened: StatEntryType[] = [];
  private wasDeduplicated = false;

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

  /**
   * True when the save found this character's most recent snapshot already carrying this
   * `buildHash` — no row was inserted; the existing row's volatile fields and imbuement
   * `ms_remaining` were refreshed instead.
   *
   * Carried on the aggregate rather than returned as a tally, because the repository's whole API is
   * the aggregate (roadmap 51). It is a fact about what the save did to *this* snapshot.
   */
  get deduplicated(): boolean {
    return this.wasDeduplicated;
  }

  /** Set by the repository when the upsert took the dedupe path. */
  markDeduplicated(): void {
    this.wasDeduplicated = true;
  }

  /**
   * The flat stat vector this build reduces to. Empty until `flatten` has run — a snapshot's stats
   * are derived, not captured, so they only exist once the reference values have been applied.
   */
  get stats(): readonly StatEntryType[] {
    return this.flattened;
  }

  /**
   * Derives the flat stat vector: talent effects × rank, rolled attributes `perLevel × level`,
   * applied imbuements at the recorded tier's value, and item base stats — one entry per
   * `(statKey, source)`, so every total stays explainable by where it came from.
   *
   * Encapsulation is the payoff: the caller sees the vector, never the intermediate multiplications.
   */
  flatten(reference: StatReferenceValuesType): FlattenReportType {
    const totals = new StatVector();

    this.addTalentContributions(reference, totals);
    const attributeReport = this.addRarityAttributeContributions(reference, totals);
    const unknownImbuementGameKeys = this.addImbuementContributions(reference, totals);
    this.addItemBaseContributions(reference, totals);

    this.flattened = totals.toRows();

    return { ...attributeReport, unknownImbuementGameKeys };
  }

  private addTalentContributions(reference: StatReferenceValuesType, totals: StatVector): void {
    const effectsByNode = new Map<string, StatReferenceValuesType['talentEffects']>();

    for (const effect of reference.talentEffects) {
      const list = effectsByNode.get(effect.nodeGameKey) ?? [];
      list.push(effect);
      effectsByNode.set(effect.nodeGameKey, list);
    }

    for (const talent of this.props.talents) {
      for (const effect of effectsByNode.get(talent.nodeGameKey) ?? []) {
        const contribution = effect.isPerRank ? effect.value * talent.rank : effect.value;

        for (const statKey of expandEffectKey(effect.effectKey)) {
          totals.add(statKey, StatSource.TALENT, contribution);
        }
      }
    }
  }

  private addRarityAttributeContributions(
    reference: StatReferenceValuesType,
    totals: StatVector,
  ): Pick<FlattenReportType, 'unknownAttributeGameIds' | 'unmappedAttributeGameIds'> {
    const referenceByGameId = new Map(
      reference.rarityAttributes.map((each) => [each.gameId, each]),
    );
    const unknown = new Set<number>();
    const unmapped = new Set<number>();

    for (const piece of this.props.equipment) {
      for (const attribute of piece.attributes) {
        const known = referenceByGameId.get(attribute.attributeGameId);

        if (known === undefined) {
          unknown.add(attribute.attributeGameId);
          continue;
        }

        const statKey = statKeyForAttributeGameId(attribute.attributeGameId);

        if (statKey === undefined) {
          unmapped.add(attribute.attributeGameId);
          continue;
        }

        // `absorb_all` is one attribute standing for six, exactly as the talent of that name is.
        for (const expanded of expandEffectKey(statKey)) {
          totals.add(expanded, StatSource.RARITY_ATTR, known.perLevel * attribute.level);
        }
      }
    }

    return {
      unknownAttributeGameIds: [...unknown],
      unmappedAttributeGameIds: [...unmapped],
    };
  }

  /**
   * Mirrors the rarity-attribute path. The imbuement row *is* the tier — `strike:basic`,
   * `strike:intricate` and `strike:powerful` are three rows carrying 5, 15 and 40 — so the value is
   * taken as recorded and never scaled by a tier index.
   *
   * `msRemaining` is not consulted. An expired imbuement is a build question, not a flattening one,
   * and it stays outside the build hash for the same reason.
   */
  private addImbuementContributions(
    reference: StatReferenceValuesType,
    totals: StatVector,
  ): string[] {
    const referenceByGameKey = new Map(
      reference.imbuementEffects.map((each) => [each.gameKey, each]),
    );
    const unknown = new Set<string>();

    for (const piece of this.props.equipment) {
      for (const applied of piece.imbuements) {
        const gameKey = `${applied.imbuementGameId}:${applied.tier}`;
        const known = referenceByGameKey.get(gameKey);

        if (known === undefined) {
          unknown.add(gameKey);
          continue;
        }

        for (const statKey of expandEffectKey(known.effectKey)) {
          totals.add(statKey, StatSource.IMBUEMENT, known.value);
        }

        // Strike's flat `critChance` +5, which does not move with the tier. Null on the other 21.
        if (known.bonusEffectKey !== null && known.bonusValue !== null) {
          for (const statKey of expandEffectKey(known.bonusEffectKey)) {
            totals.add(statKey, StatSource.IMBUEMENT, known.bonusValue);
          }
        }
      }
    }

    return [...unknown];
  }

  private addItemBaseContributions(reference: StatReferenceValuesType, totals: StatVector): void {
    const statsByItem = new Map<string, StatReferenceValuesType['itemBaseStats']>();

    for (const stat of reference.itemBaseStats) {
      const list = statsByItem.get(stat.itemGameKey) ?? [];
      list.push(stat);
      statsByItem.set(stat.itemGameKey, list);
    }

    // Per worn piece, not per distinct item — two rings of the same item both contribute.
    for (const piece of this.props.equipment) {
      for (const stat of statsByItem.get(piece.itemGameKey) ?? []) {
        totals.add(stat.statKey, StatSource.ITEM_BASE, stat.value);
      }
    }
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
