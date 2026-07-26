import { eq, sql } from 'drizzle-orm';

import { PG_ERROR, rejectedDatabaseError } from '../database-error.harness';
import { firstRow, IntegrationTestHarness } from '../integration-test.harness';
import { seedGameSnapshotFactory } from './game-snapshot.schema.integration.mock';
import { hunt, huntMonster } from './hunt.schema';
import { monster, monsterLoot, monsterResist } from './monster.schema';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  return { sut: harness.db, harness };
}

async function seedMonster(db: Awaited<ReturnType<typeof makeSut>>['sut'], snapshotId: number) {
  const row = firstRow(
    await db
      .insert(monster)
      .values({
        gameKey: 'glooth_bandit',
        name: 'Glooth Bandit',
        hp: 1000,
        exp: 900,
        armor: 30,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .returning({ id: monster.id }),
  );

  return row.id;
}

describe('monster and hunt schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('natural keys', () => {
    it('should constrain monster and hunt game keys to be unique', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      await seedMonster(sut, seedSnapshotId);

      const error = await rejectedDatabaseError(seedMonster(sut, seedSnapshotId));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('monster_game_key_key');
    });

    it('should upsert a monster by game key, leaving one row with the second values', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      await seedMonster(sut, seedSnapshotId);

      await sut
        .insert(monster)
        .values({
          gameKey: 'glooth_bandit',
          name: 'Glooth Bandit',
          hp: 1500,
          exp: 1200,
          firstSeenSnapshotId: seedSnapshotId,
          lastSeenSnapshotId: seedSnapshotId,
        })
        .onConflictDoUpdate({
          target: monster.gameKey,
          set: { hp: 1500, exp: 1200 },
        });

      const rows = await sut.select().from(monster);

      expect(rows).toHaveLength(1);
      expect(firstRow(rows)).toEqual(expect.objectContaining({ hp: 1500, exp: 1200 }));
    });
  });

  describe('monster_resist', () => {
    it('should reject a second row for the same monster and element', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      await sut.insert(monsterResist).values({ monsterId, element: 'fire', value: 20 });

      const error = await rejectedDatabaseError(
        sut.insert(monsterResist).values({ monsterId, element: 'fire', value: -10 }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('monster_resist_monster_element_key');
    });
  });

  describe('referential integrity', () => {
    it('should cascade a monster delete to its resist, loot and hunt_monster rows', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      const huntRow = firstRow(
        await sut
          .insert(hunt)
          .values({
            gameKey: 'troll-cave',
            name: 'Troll Cave',
            minLevel: 1,
            firstSeenSnapshotId: seedSnapshotId,
            lastSeenSnapshotId: seedSnapshotId,
          })
          .returning({ id: hunt.id }),
      );

      await sut.insert(monsterResist).values({ monsterId, element: 'earth', value: -10 });
      await sut
        .insert(monsterLoot)
        .values({ monsterId, entryIndex: 0, itemKey: 'gold coin', chance: 65_300, maxAmount: 12 });
      await sut
        .insert(huntMonster)
        .values({ huntId: huntRow.id, monsterId, position: 0, weight: 55 });

      await sut.delete(monster).where(eq(monster.id, monsterId));

      expect(await sut.select().from(monsterResist)).toEqual([]);
      expect(await sut.select().from(monsterLoot)).toEqual([]);
      expect(await sut.select().from(huntMonster)).toEqual([]);
      expect(await sut.select().from(hunt)).toHaveLength(1);
    });

    it('should reject a first_seen_snapshot_id that references no game_snapshot row', async () => {
      const { sut } = await makeSut();

      const error = await rejectedDatabaseError(seedMonster(sut, 999_999));

      expect(error.code).toBe(PG_ERROR.FOREIGN_KEY_VIOLATION);
      expect(error.constraint).toBe('monster_first_seen_snapshot_id_game_snapshot_id_fk');
    });

    it('should keep the hunt when its boss monster is deleted', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      await sut.insert(hunt).values({
        gameKey: 'elf-lair',
        name: 'Elf',
        minLevel: 8,
        bossMonsterId: monsterId,
        firstSeenSnapshotId: seedSnapshotId,
        lastSeenSnapshotId: seedSnapshotId,
      });

      await sut.delete(monster).where(eq(monster.id, monsterId));

      const row = firstRow(await sut.select().from(hunt));

      expect(row.bossMonsterId).toBeNull();
    });
  });

  describe('monster_loot', () => {
    it('should allow the same item key twice on one monster', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);

      await sut.insert(monsterLoot).values([
        { monsterId, entryIndex: 0, itemKey: 'gold coin', chance: 65_300 },
        { monsterId, entryIndex: 1, itemKey: 'gold coin', chance: 10_000 },
      ]);

      const result = await sut.execute<{ count: string }>(
        sql`SELECT count(*)::text AS count FROM monster_loot`,
      );

      expect(firstRow(result.rows).count).toBe('2');
    });
  });
});
