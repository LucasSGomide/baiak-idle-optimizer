import { createHash } from 'node:crypto';

import { BadRequestException } from '@nestjs/common';

import { Element } from '../value-object/element.enum';
import type { EquipSlot } from '../value-object/equip-slot.enum';
import type { ImbuementTier } from '../value-object/imbuement-tier.enum';
import { StatSource } from '../value-object/stat-source.enum';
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

/** One derived stat, and the kind of thing that contributed it. */
export interface SnapshotStatType {
  statKey: string;
  value: number;
  source: StatSource;
}

/**
 * The reference values flattening multiplies against. Handed in by the caller: the aggregate never
 * reaches for a DAO, and these are read models the application layer owns.
 */
export interface StatReferenceValuesType {
  talentEffects: {
    nodeGameKey: string;
    effectKey: string;
    value: number;
    /** True: contributes `value × rank` (smalls). False: contributes once (notables). */
    isPerRank: boolean;
  }[];
  rarityAttributes: { gameId: number; name: string; perLevel: number }[];
  itemBaseStats: { itemGameKey: string; statKey: string; value: number }[];
}

/** What flattening could not account for, for the caller to log in one line. */
export interface FlattenReportType {
  /** Rarity attributes the reference bundle does not know — skipped, never guessed. */
  unknownAttributeGameIds: number[];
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
  private flattened: SnapshotStatType[] = [];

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
   * The flat stat vector this build reduces to. Empty until `flatten` has run — a snapshot's stats
   * are derived, not captured, so they only exist once the reference values have been applied.
   */
  get stats(): readonly SnapshotStatType[] {
    return this.flattened;
  }

  /**
   * Derives the flat stat vector: talent effects × rank, rolled attributes `perLevel × level`, and
   * item base stats — one entry per `(statKey, source)`, so every total stays explainable by where
   * it came from.
   *
   * `source = imbuement` entries are deliberately not produced: imbuement effect values are not
   * seeded yet (roadmap 02 gap). Applied imbuements are skipped without failing; the source stays
   * in the `StatSource` vocabulary for when the values land.
   *
   * Encapsulation is the payoff: the caller sees the vector, never the intermediate multiplications.
   */
  flatten(reference: StatReferenceValuesType): FlattenReportType {
    const totals = new StatTotals();

    this.addTalentContributions(reference, totals);
    const unknownAttributeGameIds = this.addRarityAttributeContributions(reference, totals);
    this.addItemBaseContributions(reference, totals);

    this.flattened = totals.toRows();

    return { unknownAttributeGameIds };
  }

  private addTalentContributions(reference: StatReferenceValuesType, totals: StatTotals): void {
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
    totals: StatTotals,
  ): number[] {
    const referenceByGameId = new Map(
      reference.rarityAttributes.map((each) => [each.gameId, each]),
    );
    const unknown = new Set<number>();

    for (const piece of this.props.equipment) {
      for (const attribute of piece.attributes) {
        const known = referenceByGameId.get(attribute.attributeGameId);

        if (known === undefined) {
          unknown.add(attribute.attributeGameId);
          continue;
        }

        totals.add(
          statKeyFromAttributeName(known.name),
          StatSource.RARITY_ATTR,
          known.perLevel * attribute.level,
        );
      }
    }

    return [...unknown];
  }

  private addItemBaseContributions(reference: StatReferenceValuesType, totals: StatTotals): void {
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

/** One accumulator per `(statKey, source)` — a key contributed by two sources stays two entries. */
class StatTotals {
  private readonly totals = new Map<string, SnapshotStatType>();

  add(statKey: string, source: StatSource, value: number): void {
    const key = `${source} ${statKey}`;
    const existing = this.totals.get(key);

    if (existing === undefined) {
      this.totals.set(key, { statKey, source, value });
      return;
    }

    existing.value += value;
  }

  toRows(): SnapshotStatType[] {
    return [...this.totals.values()];
  }
}

/**
 * `absorb_all` / `dmg_all` mean all seven elements. The seeder stores them as one key on purpose;
 * expansion into per-element entries happens here (recorded decision, roadmap 02 task 06).
 */
function expandEffectKey(effectKey: string): string[] {
  if (effectKey === 'absorb_all' || effectKey === 'dmg_all') {
    const prefix = effectKey === 'absorb_all' ? 'absorb' : 'dmg';
    return Object.values(Element).map((element) => `${prefix}_${element}`);
  }

  return [effectKey];
}

/** `Crit Chance` → `critChance`, `HP Regen` → `hpRegen` — deterministic lower camel case. */
function statKeyFromAttributeName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word, index) =>
      index === 0 ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join('');
}
