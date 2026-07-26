import { eq } from 'drizzle-orm';

import { PG_ERROR, rejectedDatabaseError } from '../../database-error.harness';
import { firstRow, IntegrationTestHarness } from '../../integration-test.harness';
import { rarityAttribute } from '../../schemas/rarity-attribute.schema';
import { vocation } from '../../schemas/vocation.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import { loadReferenceSources } from '../reference-source.loader';
import type { SeederContext } from '../static-data.seeder';
import { seedServerConfig } from './server-config.seeder';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (sha256: string): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources, snapshotId: seedSnapshotId };
  };

  return { sut: seedServerConfig, harness, db: harness.db, contextFor };
}

describe('seedServerConfig', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('schema', () => {
    it('should reject a second vocation row for the same vocation', async () => {
      const { sut, db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));
      await sut(context);

      const error = await rejectedDatabaseError(
        db.insert(vocation).values({
          vocation: 'knight',
          hpPerLevel: 99,
          manaPerLevel: 99,
          firstSeenSnapshotId: context.snapshotId,
          lastSeenSnapshotId: context.snapshotId,
        }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('vocation_vocation_key');
    });

    it('should reject a second rarity attribute for the same game id', async () => {
      const { sut, db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));
      await sut(context);

      const error = await rejectedDatabaseError(
        db.insert(rarityAttribute).values({
          gameId: 5,
          name: 'Any Other Name',
          perLevel: 1,
          isPct: false,
          firstSeenSnapshotId: context.snapshotId,
          lastSeenSnapshotId: context.snapshotId,
        }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('rarity_attribute_game_id_key');
    });
  });

  describe('seeding', () => {
    it('should insert the five vocations and the thirty-two rarity attributes', async () => {
      const { sut, db, contextFor } = await makeSut();

      await sut(await contextFor('a'.repeat(64)));

      expect(await db.select().from(vocation)).toHaveLength(5);
      expect(await db.select().from(rarityAttribute)).toHaveLength(32);
    });

    it.each([
      [5, 'Crit Chance', 0.35, true],
      [2, 'Defense', 2.0, false],
    ])('should read rarity attribute %i back as %s', async (gameId, name, perLevel, isPct) => {
      const { sut, db, contextFor } = await makeSut();
      await sut(await contextFor('a'.repeat(64)));

      const row = firstRow(
        await db.select().from(rarityAttribute).where(eq(rarityAttribute.gameId, gameId)),
      );

      expect(row).toMatchObject({ name, perLevel, isPct });
    });

    it('should read the knight gains back as 15 hp and 5 mana per level', async () => {
      const { sut, db, contextFor } = await makeSut();
      await sut(await contextFor('a'.repeat(64)));

      const row = firstRow(await db.select().from(vocation).where(eq(vocation.vocation, 'knight')));

      expect(row).toMatchObject({ hpPerLevel: 15, manaPerLevel: 5 });
    });
  });

  describe('re-running against a newer snapshot', () => {
    it('should keep the row counts and advance only last_seen_snapshot_id', async () => {
      const { sut, db, contextFor } = await makeSut();
      const first = await contextFor('a'.repeat(64));
      await sut(first);

      const second = await contextFor('c'.repeat(64));
      await sut(second);

      const vocations = await db.select().from(vocation);
      const attributes = await db.select().from(rarityAttribute);

      expect(vocations).toHaveLength(5);
      expect(attributes).toHaveLength(32);
      expect(
        [...vocations, ...attributes].every((row) => row.firstSeenSnapshotId === first.snapshotId),
      ).toBe(true);
      expect(
        [...vocations, ...attributes].every((row) => row.lastSeenSnapshotId === second.snapshotId),
      ).toBe(true);
    });
  });
});
