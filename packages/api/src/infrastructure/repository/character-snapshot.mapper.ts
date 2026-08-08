import { NotFoundException } from '@nestjs/common';

import type {
  character,
  characterSnapshot,
  snapshotEquipment,
  snapshotEquipmentAttr,
  snapshotImbuement,
  snapshotTalent,
} from '../../config/database/schemas/character.schema';
import type {
  EQUIP_SLOT_VALUES,
  IMBUEMENT_TIER_VALUES,
  TIER_VALUES,
  VOCATION_VALUES,
} from '../../config/database/schemas/enums.schema';
import type {
  CharacterSnapshot,
  SnapshotEquipmentType,
  SnapshotImbuementType,
} from '../../domain/aggregate/character-snapshot.aggregate';

/**
 * Maps the domain aggregate onto row values (gotcha #3). The aggregate speaks in game keys; the
 * repository resolves those onto surrogate ids and hands the maps in — a missing entry means the
 * reference catalog is behind the live game and `db:seed:reference` needs a run.
 *
 * The domain enums duplicate the Postgres enum values on purpose (domain imports no schema); the
 * casts below are where that equivalence is asserted.
 */

type CharacterInsert = typeof character.$inferInsert;
type SnapshotInsert = typeof characterSnapshot.$inferInsert;
type TalentInsert = typeof snapshotTalent.$inferInsert;
type EquipmentInsert = typeof snapshotEquipment.$inferInsert;
type EquipmentAttrInsert = typeof snapshotEquipmentAttr.$inferInsert;
type ImbuementInsert = typeof snapshotImbuement.$inferInsert;

/** `vampirism` + `intricate` → the `imbuement.game_key` natural key `vampirism:intricate`. */
export function toImbuementGameKey(imbuement: SnapshotImbuementType): string {
  return `${imbuement.imbuementGameId}:${imbuement.tier}`;
}

export function toCharacterValues(snapshot: CharacterSnapshot): CharacterInsert {
  return {
    gameId: snapshot.gameId,
    name: snapshot.name,
    vocation: snapshot.vocation as (typeof VOCATION_VALUES)[number],
  };
}

export function toSnapshotValues(
  snapshot: CharacterSnapshot,
  characterId: number,
  gameSnapshotId: number,
): SnapshotInsert {
  return {
    characterId,
    gameSnapshotId,
    capturedAt: snapshot.capturedAt,
    // A brand-new row was seen exactly once, so far.
    lastSeenAt: snapshot.capturedAt,
    level: snapshot.level,
    buildHash: snapshot.buildHash,
    skills: snapshot.skills,
    volatile: snapshot.volatile,
  };
}

export function toTalentRows(
  snapshot: CharacterSnapshot,
  snapshotId: number,
  nodeIdByGameKey: ReadonlyMap<string, number>,
): TalentInsert[] {
  return snapshot.talents.map((talent) => ({
    snapshotId,
    nodeId: resolve(nodeIdByGameKey, talent.nodeGameKey, 'talent node'),
    rank: talent.rank,
  }));
}

export function toEquipmentValues(
  piece: SnapshotEquipmentType,
  snapshotId: number,
  itemIdByGameKey: ReadonlyMap<string, number>,
): EquipmentInsert {
  return {
    snapshotId,
    slot: piece.slot as (typeof EQUIP_SLOT_VALUES)[number],
    itemId: resolve(itemIdByGameKey, piece.itemGameKey, 'item'),
    tier: piece.tier as (typeof TIER_VALUES)[number],
  };
}

export function toEquipmentAttrRows(
  piece: SnapshotEquipmentType,
  snapshotEquipmentId: number,
  attributeIdByGameId: ReadonlyMap<number, number>,
): EquipmentAttrInsert[] {
  return piece.attributes.map((attribute) => ({
    snapshotEquipmentId,
    rarityAttributeId: resolve(attributeIdByGameId, attribute.attributeGameId, 'rarity attribute'),
    level: attribute.level,
  }));
}

export function toImbuementRows(
  piece: SnapshotEquipmentType,
  snapshotEquipmentId: number,
  imbuementIdByGameKey: ReadonlyMap<string, number>,
): ImbuementInsert[] {
  return piece.imbuements.map((imbuement) => ({
    snapshotEquipmentId,
    imbuementId: resolve(imbuementIdByGameKey, toImbuementGameKey(imbuement), 'imbuement'),
    tier: imbuement.tier as (typeof IMBUEMENT_TIER_VALUES)[number],
    msRemaining: imbuement.msRemaining,
  }));
}

function resolve<K>(map: ReadonlyMap<K, number>, key: K, label: string): number {
  const id = map.get(key);

  if (id === undefined) {
    throw new NotFoundException(
      `Unknown ${label} "${String(key)}" — the reference catalog is behind the game; run db:seed:reference`,
    );
  }

  return id;
}
