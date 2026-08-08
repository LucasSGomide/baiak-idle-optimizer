import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lte, or } from 'drizzle-orm';

import type {
  CharacterDao,
  CharacterReadModel,
  CharacterBracketReadModel,
  CharacterSnapshotReadModel,
  PartyMemberReadModel,
  SnapshotBracketReadModel,
  SnapshotEquipmentReadModel,
} from '../../application/dao/character.dao';
import {
  character,
  characterSnapshot,
  snapshotEquipment,
  snapshotEquipmentAttr,
  snapshotImbuement,
  snapshotStat,
  snapshotTalent,
} from '../../config/database/schemas/character.schema';
import { imbuement } from '../../config/database/schemas/imbuement.schema';
import { item } from '../../config/database/schemas/item.schema';
import { rarityAttribute } from '../../config/database/schemas/rarity-attribute.schema';
import { talentNode } from '../../config/database/schemas/talent-node.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import type { ImbuementTier } from '../../domain/value-object/imbuement-tier.enum';
import type { StatSource } from '../../domain/value-object/stat-source.enum';
import type { Tier } from '../../domain/value-object/tier.enum';
import type { Vocation } from '../../domain/value-object/vocation.enum';

/**
 * A party holds at most one character per vocation, so the character count is single digits — the
 * per-character latest-snapshot query beats the complexity of a window-function join at this size.
 */
@Injectable()
export class DrizzleCharacterDao implements CharacterDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  async listPartyMembers(): Promise<PartyMemberReadModel[]> {
    const rows = await this.handle
      .select({ characterId: character.id, name: character.name, vocation: character.vocation })
      .from(character)
      .orderBy(character.id);

    return rows.map((row) => ({ ...row, vocation: row.vocation as Vocation }));
  }

  async listSnapshotBrackets(startedAt: Date, endedAt: Date): Promise<CharacterBracketReadModel[]> {
    const characters = await this.handle
      .select({ id: character.id })
      .from(character)
      .orderBy(character.id);

    return Promise.all(
      characters.map(async (row) => ({
        characterId: row.id,
        before: await this.nearestSnapshot(row.id, startedAt, 'before'),
        after: await this.nearestSnapshot(row.id, endedAt, 'after'),
      })),
    );
  }

  /**
   * The snapshot closest to `moment` on the requested side, or undefined when there is none.
   *
   * A snapshot row is not an instant, it is the span a build was observed over, and since roadmap
   * 54 the two ends of that span are named: `captured_at` is when the build was first seen and
   * `last_seen_at` is when it was last seen. Each side of the bracket asks about a different end.
   *
   * - **before** — "which build was already running when the window opened", so it asks
   *   `captured_at`. `created_at` stays in the `or` for the rows written before the freeze, whose
   *   `captured_at` was dragged past their own window and would otherwise bracket nothing.
   * - **after** — "which build was still being observed once the window closed", so it asks
   *   `last_seen_at`. Asking `captured_at` here is what broke when the column stopped moving: a
   *   run whose build never changed has no snapshot *first seen* after it, only one *last seen*
   *   after it, and 71 of 79 captures are exactly that shape.
   */
  private async nearestSnapshot(
    characterId: number,
    moment: Date,
    side: 'before' | 'after',
  ): Promise<SnapshotBracketReadModel | undefined> {
    const rows = await this.handle
      .select({
        snapshotId: characterSnapshot.id,
        characterId: characterSnapshot.characterId,
        capturedAt: characterSnapshot.capturedAt,
        lastSeenAt: characterSnapshot.lastSeenAt,
        buildHash: characterSnapshot.buildHash,
      })
      .from(characterSnapshot)
      .where(
        and(
          eq(characterSnapshot.characterId, characterId),
          side === 'before'
            ? or(
                lte(characterSnapshot.capturedAt, moment),
                lte(characterSnapshot.createdAt, moment),
              )
            : gte(characterSnapshot.lastSeenAt, moment),
        ),
      )
      .orderBy(
        side === 'before' ? desc(characterSnapshot.capturedAt) : asc(characterSnapshot.lastSeenAt),
      )
      .limit(1);

    return rows[0];
  }

  async listWithLatestSnapshot(): Promise<CharacterReadModel[]> {
    const characterRows = await this.handle
      .select({
        id: character.id,
        gameId: character.gameId,
        name: character.name,
        vocation: character.vocation,
      })
      .from(character)
      .orderBy(character.name);

    const readModels: CharacterReadModel[] = [];

    for (const row of characterRows) {
      const snapshot = await this.latestSnapshot(row.id);

      readModels.push({
        gameId: row.gameId,
        name: row.name,
        vocation: row.vocation as Vocation,
        // The read model exposes an explicit null: the field is part of the wire shape and
        // omitting it would change the response, which absence of a snapshot must not do.
        snapshot: snapshot ?? null,
      });
    }

    return readModels;
  }

  private async latestSnapshot(
    characterId: number,
  ): Promise<CharacterSnapshotReadModel | undefined> {
    const rows = await this.handle
      .select({
        id: characterSnapshot.id,
        capturedAt: characterSnapshot.capturedAt,
        lastSeenAt: characterSnapshot.lastSeenAt,
        level: characterSnapshot.level,
        skills: characterSnapshot.skills,
      })
      .from(characterSnapshot)
      .where(eq(characterSnapshot.characterId, characterId))
      .orderBy(desc(characterSnapshot.capturedAt), desc(characterSnapshot.id))
      .limit(1);
    const [row] = rows;

    if (row === undefined) return undefined;

    return {
      capturedAt: row.capturedAt,
      lastSeenAt: row.lastSeenAt,
      level: row.level,
      skills: (row.skills ?? {}) as Record<string, number>,
      talents: await this.talents(row.id),
      equipment: await this.equipment(row.id),
      stats: await this.stats(row.id),
    };
  }

  private async talents(snapshotId: number) {
    return this.handle
      .select({
        nodeGameKey: talentNode.gameKey,
        nodeName: talentNode.name,
        rank: snapshotTalent.rank,
      })
      .from(snapshotTalent)
      .innerJoin(talentNode, eq(snapshotTalent.nodeId, talentNode.id))
      .where(eq(snapshotTalent.snapshotId, snapshotId))
      .orderBy(talentNode.gameKey);
  }

  private async equipment(snapshotId: number): Promise<SnapshotEquipmentReadModel[]> {
    const pieces = await this.handle
      .select({
        id: snapshotEquipment.id,
        slot: snapshotEquipment.slot,
        itemGameKey: item.gameKey,
        tier: snapshotEquipment.tier,
      })
      .from(snapshotEquipment)
      .innerJoin(item, eq(snapshotEquipment.itemId, item.id))
      .where(eq(snapshotEquipment.snapshotId, snapshotId))
      .orderBy(snapshotEquipment.slot);

    if (pieces.length === 0) return [];

    const pieceIds = pieces.map((piece) => piece.id);

    const attributeRows = await this.handle
      .select({
        snapshotEquipmentId: snapshotEquipmentAttr.snapshotEquipmentId,
        attributeGameId: rarityAttribute.gameId,
        name: rarityAttribute.name,
        level: snapshotEquipmentAttr.level,
      })
      .from(snapshotEquipmentAttr)
      .innerJoin(rarityAttribute, eq(snapshotEquipmentAttr.rarityAttributeId, rarityAttribute.id))
      .where(inArray(snapshotEquipmentAttr.snapshotEquipmentId, pieceIds));

    const imbuementRows = await this.handle
      .select({
        snapshotEquipmentId: snapshotImbuement.snapshotEquipmentId,
        imbuementGameId: imbuement.gameId,
        tier: snapshotImbuement.tier,
        msRemaining: snapshotImbuement.msRemaining,
      })
      .from(snapshotImbuement)
      .innerJoin(imbuement, eq(snapshotImbuement.imbuementId, imbuement.id))
      .where(inArray(snapshotImbuement.snapshotEquipmentId, pieceIds));

    return pieces.map((piece) => ({
      slot: piece.slot as EquipSlot,
      itemGameKey: piece.itemGameKey,
      tier: piece.tier as Tier,
      attributes: attributeRows
        .filter((attribute) => attribute.snapshotEquipmentId === piece.id)
        .map(({ snapshotEquipmentId: _snapshotEquipmentId, ...attribute }) => attribute),
      imbuements: imbuementRows
        .filter((applied) => applied.snapshotEquipmentId === piece.id)
        .map(({ snapshotEquipmentId: _snapshotEquipmentId, ...applied }) => ({
          ...applied,
          tier: applied.tier as ImbuementTier,
        })),
    }));
  }

  private async stats(snapshotId: number) {
    const rows = await this.handle
      .select({
        statKey: snapshotStat.statKey,
        value: snapshotStat.value,
        source: snapshotStat.source,
      })
      .from(snapshotStat)
      .where(eq(snapshotStat.snapshotId, snapshotId))
      .orderBy(snapshotStat.source, snapshotStat.statKey);

    return rows.map((row) => ({ ...row, source: row.source as StatSource }));
  }
}
