import {
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';

import {
  character,
  characterSnapshot,
  snapshotEquipment,
  snapshotEquipmentAttr,
  snapshotImbuement,
  snapshotStat,
  snapshotTalent,
} from '../../config/database/schemas/character.schema';
import { gameSnapshot } from '../../config/database/schemas/game-snapshot.schema';
import { imbuement } from '../../config/database/schemas/imbuement.schema';
import { item } from '../../config/database/schemas/item.schema';
import { rarityAttribute } from '../../config/database/schemas/rarity-attribute.schema';
import { talentNode } from '../../config/database/schemas/talent-node.schema';
import { DATABASE, type AppDatabase } from '../../config/modules/database.module';
import type { CharacterSnapshot } from '../../domain/aggregate/character-snapshot.aggregate';
import type {
  CharacterSnapshotRepository,
  SaveSnapshotResultType,
} from '../../domain/repository/character-snapshot.repository';
import {
  toCharacterValues,
  toEquipmentAttrRows,
  toEquipmentValues,
  toImbuementGameKey,
  toImbuementRows,
  toSnapshotValues,
  toTalentRows,
} from './character-snapshot.mapper';

type TransactionType = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

@Injectable()
export class DrizzleCharacterSnapshotRepository implements CharacterSnapshotRepository {
  private readonly logger = new Logger(DrizzleCharacterSnapshotRepository.name);

  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  async save(snapshot: CharacterSnapshot): Promise<SaveSnapshotResultType> {
    try {
      return await this.db.transaction(async (tx) => {
        const gameSnapshotId = await this.latestGameSnapshotId(tx);
        const characterId = await this.upsertCharacter(tx, snapshot);
        const latest = await this.latestSnapshot(tx, characterId);

        if (latest !== undefined && latest.buildHash === snapshot.buildHash) {
          await this.refreshVolatile(tx, snapshot, latest.id);
          return { characterId, snapshotId: latest.id, deduplicated: true };
        }

        const snapshotId = await this.insertSnapshot(tx, snapshot, characterId, gameSnapshotId);
        await this.replaceStats(tx, snapshot, snapshotId);

        return { characterId, snapshotId, deduplicated: false };
      });
    } catch (error) {
      throw this.rethrow(error, 'Failed to persist character snapshot', {
        gameId: snapshot.gameId,
      });
    }
  }

  /**
   * The derived stat vector, replaced wholesale in the snapshot's own transaction — re-flattening
   * never duplicates, and a snapshot is never briefly visible without its stats.
   */
  private async replaceStats(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
    snapshotId: number,
  ): Promise<void> {
    await tx.delete(snapshotStat).where(eq(snapshotStat.snapshotId, snapshotId));

    if (snapshot.stats.length === 0) return;

    await tx
      .insert(snapshotStat)
      .values(
        snapshot.stats.map((stat) => ({ snapshotId, ...stat, source: stat.source as string })),
      );
  }

  /** Snapshots are judged against the server state live when taken — the latest reference bundle. */
  private async latestGameSnapshotId(tx: TransactionType): Promise<number> {
    const rows = await tx
      .select({ id: gameSnapshot.id })
      .from(gameSnapshot)
      .orderBy(desc(gameSnapshot.id))
      .limit(1);
    const [row] = rows;

    if (row === undefined) {
      throw new NotFoundException(
        'No game_snapshot row exists — run db:seed:reference before capturing characters',
      );
    }

    return row.id;
  }

  private async upsertCharacter(tx: TransactionType, snapshot: CharacterSnapshot): Promise<number> {
    const values = toCharacterValues(snapshot);
    const rows = await tx
      .insert(character)
      .values(values)
      .onConflictDoUpdate({
        target: character.gameId,
        set: { name: values.name, vocation: values.vocation, updatedAt: sql`now()` },
      })
      .returning({ id: character.id });
    const [row] = rows;

    if (row === undefined) {
      throw new InternalServerErrorException('Character upsert returned no row');
    }

    return row.id;
  }

  private async latestSnapshot(
    tx: TransactionType,
    characterId: number,
  ): Promise<{ id: number; buildHash: string } | undefined> {
    const rows = await tx
      .select({ id: characterSnapshot.id, buildHash: characterSnapshot.buildHash })
      .from(characterSnapshot)
      .where(eq(characterSnapshot.characterId, characterId))
      .orderBy(desc(characterSnapshot.capturedAt), desc(characterSnapshot.id))
      .limit(1);

    return rows[0];
  }

  /**
   * The dedupe path: the build is unchanged, so the existing row absorbs the newer capture —
   * volatile fields, capture time and imbuement hunt time move; everything hashed stays put.
   */
  private async refreshVolatile(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
    snapshotId: number,
  ): Promise<void> {
    await tx
      .update(characterSnapshot)
      .set({ volatile: snapshot.volatile, capturedAt: snapshot.capturedAt })
      .where(eq(characterSnapshot.id, snapshotId));

    const equipmentRows = await tx
      .select({ id: snapshotEquipment.id, slot: snapshotEquipment.slot })
      .from(snapshotEquipment)
      .where(eq(snapshotEquipment.snapshotId, snapshotId));
    const equipmentIdBySlot = new Map(equipmentRows.map((row) => [row.slot as string, row.id]));

    const imbuementIdByGameKey = await this.resolveImbuementIds(tx, snapshot, null);

    for (const piece of snapshot.equipment) {
      const snapshotEquipmentId = equipmentIdBySlot.get(piece.slot);
      if (snapshotEquipmentId === undefined) continue;

      for (const applied of piece.imbuements) {
        const imbuementId = imbuementIdByGameKey.get(toImbuementGameKey(applied));
        if (imbuementId === undefined) continue;

        await tx
          .update(snapshotImbuement)
          .set({ msRemaining: applied.msRemaining })
          .where(
            and(
              eq(snapshotImbuement.snapshotEquipmentId, snapshotEquipmentId),
              eq(snapshotImbuement.imbuementId, imbuementId),
            ),
          );
      }
    }
  }

  private async insertSnapshot(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
    characterId: number,
    gameSnapshotId: number,
  ): Promise<number> {
    const rows = await tx
      .insert(characterSnapshot)
      .values(toSnapshotValues(snapshot, characterId, gameSnapshotId))
      .returning({ id: characterSnapshot.id });
    const [row] = rows;

    if (row === undefined) {
      throw new InternalServerErrorException('Snapshot insert returned no row');
    }
    const snapshotId = row.id;

    const nodeIdByGameKey = await this.resolveTalentNodeIds(tx, snapshot);
    const talentRows = toTalentRows(snapshot, snapshotId, nodeIdByGameKey);
    if (talentRows.length > 0) {
      await tx.insert(snapshotTalent).values(talentRows);
    }

    const itemIdByGameKey = await this.resolveItemIds(tx, snapshot);
    const attributeIdByGameId = await this.resolveRarityAttributeIds(tx, snapshot);
    const imbuementIdByGameKey = await this.resolveImbuementIds(tx, snapshot, gameSnapshotId);

    for (const piece of snapshot.equipment) {
      const equipmentRows = await tx
        .insert(snapshotEquipment)
        .values(toEquipmentValues(piece, snapshotId, itemIdByGameKey))
        .returning({ id: snapshotEquipment.id });
      const [equipmentRow] = equipmentRows;

      if (equipmentRow === undefined) {
        throw new InternalServerErrorException('Snapshot equipment insert returned no row');
      }

      const attrRows = toEquipmentAttrRows(piece, equipmentRow.id, attributeIdByGameId);
      if (attrRows.length > 0) {
        await tx.insert(snapshotEquipmentAttr).values(attrRows);
      }

      const imbuementRows = toImbuementRows(piece, equipmentRow.id, imbuementIdByGameKey);
      if (imbuementRows.length > 0) {
        await tx.insert(snapshotImbuement).values(imbuementRows);
      }
    }

    return snapshotId;
  }

  private async resolveTalentNodeIds(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
  ): Promise<Map<string, number>> {
    const gameKeys = snapshot.talents.map((talent) => talent.nodeGameKey);
    if (gameKeys.length === 0) return new Map();

    const rows = await tx
      .select({ id: talentNode.id, gameKey: talentNode.gameKey })
      .from(talentNode)
      .where(inArray(talentNode.gameKey, gameKeys));

    return new Map(rows.map((row) => [row.gameKey, row.id]));
  }

  private async resolveItemIds(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
  ): Promise<Map<string, number>> {
    const gameKeys = snapshot.equipment.map((piece) => piece.itemGameKey);
    if (gameKeys.length === 0) return new Map();

    const rows = await tx
      .select({ id: item.id, gameKey: item.gameKey })
      .from(item)
      .where(inArray(item.gameKey, gameKeys));

    return new Map(rows.map((row) => [row.gameKey, row.id]));
  }

  private async resolveRarityAttributeIds(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
  ): Promise<Map<number, number>> {
    const gameIds = snapshot.equipment.flatMap((piece) =>
      piece.attributes.map((attribute) => attribute.attributeGameId),
    );
    if (gameIds.length === 0) return new Map();

    const rows = await tx
      .select({ id: rarityAttribute.id, gameId: rarityAttribute.gameId })
      .from(rarityAttribute)
      .where(inArray(rarityAttribute.gameId, gameIds));

    return new Map(rows.map((row) => [row.gameId, row.id]));
  }

  /**
   * Imbuement reference rows are get-or-created here: the catalog has no imbuement seeder yet
   * (roadmap 02 gap — effect values are not extracted), but an imbuement observed on a character
   * provably exists, so a name+tier row with null effect values keeps the FK honest without
   * inventing data. When `gameSnapshotId` is null (dedupe path) nothing is created — the rows
   * already exist from the original insert.
   */
  private async resolveImbuementIds(
    tx: TransactionType,
    snapshot: CharacterSnapshot,
    gameSnapshotId: number | null,
  ): Promise<Map<string, number>> {
    const applied = snapshot.equipment.flatMap((piece) => piece.imbuements);
    if (applied.length === 0) return new Map();

    const gameKeys = [...new Set(applied.map((entry) => toImbuementGameKey(entry)))];

    if (gameSnapshotId !== null) {
      const seen = new Set<string>();
      const values = applied
        .filter((entry) => {
          const key = toImbuementGameKey(entry);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((entry) => ({
          gameKey: toImbuementGameKey(entry),
          name: entry.imbuementGameId,
          tier: entry.tier as 'basic' | 'intricate' | 'powerful',
          firstSeenSnapshotId: gameSnapshotId,
          lastSeenSnapshotId: gameSnapshotId,
        }));

      await tx.insert(imbuement).values(values).onConflictDoNothing({ target: imbuement.gameKey });
    }

    const rows = await tx
      .select({ id: imbuement.id, gameKey: imbuement.gameKey })
      .from(imbuement)
      .where(inArray(imbuement.gameKey, gameKeys));

    return new Map(rows.map((row) => [row.gameKey, row.id]));
  }

  /** Driver errors are logged with context and rethrown opaque; HTTP exceptions pass through. */
  private rethrow(error: unknown, message: string, context: Record<string, unknown>): Error {
    if (error instanceof HttpException) return error;

    this.logger.error(message, { ...context, error });
    return new InternalServerErrorException(message);
  }
}
