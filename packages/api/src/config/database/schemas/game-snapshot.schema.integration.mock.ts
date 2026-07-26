import { gameSnapshot } from './game-snapshot.schema';
import { firstRow, type IntegrationTestDatabase } from '../integration-test.harness';

/**
 * Every reference row needs a provenance row to point at, so each schema suite starts from one
 * `game_snapshot`. Returns its id — the tests never assume a sequence value.
 */
export async function seedGameSnapshotFactory(
  db: IntegrationTestDatabase,
  sha256 = 'b'.repeat(64),
) {
  const row = firstRow(
    await db
      .insert(gameSnapshot)
      .values({
        bundleUrl: 'https://baiakidle.com/jogar/assets/index-Bso2MvjM.js',
        sha256,
        fetchedAt: new Date('2026-01-01T00:00:00.000Z'),
        monsterMult: {},
        activeEvents: {},
      })
      .returning({ id: gameSnapshot.id }),
  );

  return { seedSnapshotId: row.id };
}
