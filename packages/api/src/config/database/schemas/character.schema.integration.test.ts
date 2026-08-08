import { eq } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../integration-test.setup';
import { character, characterSnapshot, snapshotStat } from './character.schema';
import { seedGameSnapshotFactory } from './game-snapshot.schema.integration.mock';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const mockCharacter = {
    gameId: 'a6e1e25a-2cec-4f79-a983-1a3c95b7a533',
    name: 'Fineco',
    vocation: 'druid' as const,
  };

  return { sut: harness.db, harness, mockCharacter };
}

async function seedSnapshotFor(
  db: Awaited<ReturnType<typeof makeSut>>['sut'],
  characterId: number,
  gameSnapshotId: number,
  capturedAt: string,
) {
  const row = firstRow(
    await db
      .insert(characterSnapshot)
      .values({
        characterId,
        gameSnapshotId,
        capturedAt: new Date(capturedAt),
        lastSeenAt: new Date(capturedAt),
        level: 250,
        buildHash: 'any-build-hash',
      })
      .returning({ id: characterSnapshot.id }),
  );

  return row.id;
}

describe('character schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('character', () => {
    it('should constrain the natural key to be unique', async () => {
      const { sut, mockCharacter } = await makeSut();
      await sut.insert(character).values(mockCharacter);

      const error = await rejectedDatabaseError(
        sut.insert(character).values({ ...mockCharacter, name: 'any-other-name' }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('character_game_id_key');
    });
  });

  describe('character_snapshot', () => {
    it('should retain two snapshots of the same character rather than upserting', async () => {
      const { sut, mockCharacter } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const characterRow = firstRow(
        await sut.insert(character).values(mockCharacter).returning({ id: character.id }),
      );

      await seedSnapshotFor(sut, characterRow.id, seedSnapshotId, '2026-01-01T00:00:00.000Z');
      await seedSnapshotFor(sut, characterRow.id, seedSnapshotId, '2026-01-02T00:00:00.000Z');

      expect(await sut.select().from(characterSnapshot)).toHaveLength(2);
    });

    it('should reject a snapshot referencing a non-existent game_snapshot', async () => {
      const { sut, mockCharacter } = await makeSut();
      const characterRow = firstRow(
        await sut.insert(character).values(mockCharacter).returning({ id: character.id }),
      );

      const error = await rejectedDatabaseError(
        seedSnapshotFor(sut, characterRow.id, 999_999, '2026-01-01T00:00:00.000Z'),
      );

      expect(error.code).toBe(PG_ERROR.FOREIGN_KEY_VIOLATION);
      expect(error.constraint).toBe('character_snapshot_game_snapshot_id_game_snapshot_id_fk');
    });

    it('should cascade a snapshot delete to its snapshot_stat rows', async () => {
      const { sut, mockCharacter } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const characterRow = firstRow(
        await sut.insert(character).values(mockCharacter).returning({ id: character.id }),
      );
      const snapshotId = await seedSnapshotFor(
        sut,
        characterRow.id,
        seedSnapshotId,
        '2026-01-01T00:00:00.000Z',
      );
      await sut
        .insert(snapshotStat)
        .values({ snapshotId, statKey: 'critChance', value: 12.5, source: 'talent' });

      await sut.delete(characterSnapshot).where(eq(characterSnapshot.id, snapshotId));

      expect(await sut.select().from(snapshotStat)).toEqual([]);
    });
  });
});
