import { hunt } from './hunt.schema';
import { firstRow, type IntegrationTestDatabase } from '../integration-test.setup';

/**
 * The hunt every capture fixture belongs to — `joined` frames announce `glooth-cave` and wave
 * announcements print `Glooth Bandit`, so both resolution paths land on this row.
 */
export const MOCK_HUNT = { gameKey: 'glooth-cave', name: 'Glooth Bandit' } as const;

/**
 * Seeds one `hunt` row. Loading a capture needs it: the loader refuses a capture that resolves no
 * hunt (roadmap 21), so a suite that saves one has to put its hunt in the world first.
 */
export async function seedHuntFactory(
  db: IntegrationTestDatabase,
  snapshotId: number,
  props?: { gameKey?: string; name?: string },
) {
  const row = firstRow(
    await db
      .insert(hunt)
      .values({
        gameKey: props?.gameKey ?? MOCK_HUNT.gameKey,
        name: props?.name ?? MOCK_HUNT.name,
        minLevel: 150,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .returning({ id: hunt.id }),
  );

  return { seedHuntId: row.id };
}
