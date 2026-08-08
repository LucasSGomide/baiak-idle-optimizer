import {
  firstRow,
  type IntegrationTestDatabase,
} from '../../config/database/integration-test.setup';
import { characterSnapshot, snapshotTalent } from '../../config/database/schemas/character.schema';
import { talentNode } from '../../config/database/schemas/talent-node.schema';

/**
 * Seeds a build with an explicit `created_at`. That column is what the pair DAO resolves a run's
 * build by, and it is the whole point of these fixtures: `captured_at` is deliberately set to a
 * *misleading* instant so a test fails loudly if anything starts ordering by it again.
 */
export async function seedBuildFactory(
  db: IntegrationTestDatabase,
  options: {
    characterId: number;
    gameSnapshotId: number;
    level: number;
    buildHash: string;
    createdAt: Date;
    /** Defaults to an instant well after every capture — see the note above. */
    capturedAt?: Date;
    ranks?: Record<number, number>;
  },
) {
  const row = firstRow(
    await db
      .insert(characterSnapshot)
      .values({
        characterId: options.characterId,
        gameSnapshotId: options.gameSnapshotId,
        capturedAt: options.capturedAt ?? new Date('2099-01-01T00:00:00.000Z'),
        lastSeenAt: options.capturedAt ?? new Date('2099-01-01T00:00:00.000Z'),
        createdAt: options.createdAt,
        level: options.level,
        buildHash: options.buildHash,
      })
      .returning({ id: characterSnapshot.id }),
  );

  for (const [nodeId, rank] of Object.entries(options.ranks ?? {})) {
    await db.insert(snapshotTalent).values({ snapshotId: row.id, nodeId: Number(nodeId), rank });
  }

  return { seedSnapshotId: row.id };
}

export async function seedTalentNodeFactory(
  db: IntegrationTestDatabase,
  options: { gameSnapshotId: number; gameKey: string; name?: string },
) {
  const row = firstRow(
    await db
      .insert(talentNode)
      .values({
        gameKey: options.gameKey,
        vocation: 'paladin',
        name: options.name ?? options.gameKey,
        tier: 5,
        col: 6,
        kind: 'small',
        cost: 2,
        maxRank: 10,
        firstSeenSnapshotId: options.gameSnapshotId,
        lastSeenSnapshotId: options.gameSnapshotId,
      })
      .returning({ id: talentNode.id }),
  );

  return { seedNodeId: row.id };
}
