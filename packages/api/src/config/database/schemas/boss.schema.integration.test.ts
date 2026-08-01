import { eq, sql } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../integration-test.setup';
import { boss, bossSummon } from './boss.schema';
import { BOSS_RARITY_VALUES } from './enums.schema';
import { seedGameSnapshotFactory } from './game-snapshot.schema.integration.mock';
import { monster } from './monster.schema';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: harness.db, harness };
}

type Sut = Awaited<ReturnType<typeof makeSut>>['sut'];

async function seedMonster(db: Sut, snapshotId: number, gameKey = 'grand_master_oberon') {
  const row = firstRow(
    await db
      .insert(monster)
      .values({
        gameKey,
        name: 'Grand Master Oberon',
        hp: 60_000,
        exp: 30_000,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .returning({ id: monster.id }),
  );

  return row.id;
}

async function seedBoss(db: Sut, snapshotId: number, monsterId: number) {
  const row = firstRow(
    await db
      .insert(boss)
      .values({
        gameKey: 'grand_master_oberon',
        monsterId,
        minLevel: 100,
        rarity: 'archfoe',
        summonCount: 4,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .returning({ id: boss.id }),
  );

  return row.id;
}

describe('boss schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('natural key', () => {
    it('should constrain boss game keys to be unique', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      await seedBoss(sut, seedSnapshotId, monsterId);

      const error = await rejectedDatabaseError(seedBoss(sut, seedSnapshotId, monsterId));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('boss_game_key_key');
    });
  });

  describe('BossRarity', () => {
    it('should be a Postgres type of that name carrying exactly the declared values', async () => {
      const { sut } = await makeSut();

      const result = await sut.execute<{ value: string }>(
        sql`SELECT enumlabel AS value FROM pg_enum
            JOIN pg_type ON pg_type.oid = pg_enum.enumtypid
            WHERE pg_type.typname = 'BossRarity'
            ORDER BY enumsortorder`,
      );

      expect(result.rows.map((row) => row.value)).toEqual([...BOSS_RARITY_VALUES]);
    });

    it('should reject a rarity outside the enum', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);

      const error = await rejectedDatabaseError(
        sut.execute(sql`INSERT INTO boss
          (game_key, monster_id, min_level, rarity, first_seen_snapshot_id, last_seen_snapshot_id)
          VALUES ('x', ${monsterId}, 1, 'mythical', ${seedSnapshotId}, ${seedSnapshotId})`),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
    });
  });

  describe('boss_summon', () => {
    it('should reject a second summon row at the same position on one boss', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      const otherId = await seedMonster(sut, seedSnapshotId, 'falcon_knight');
      const bossId = await seedBoss(sut, seedSnapshotId, monsterId);
      await sut.insert(bossSummon).values({ bossId, monsterId: otherId, position: 0 });

      const error = await rejectedDatabaseError(
        sut.insert(bossSummon).values({ bossId, monsterId, position: 0 }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('boss_summon_boss_position_key');
    });

    it('should reject a summon whose monster does not exist', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      const bossId = await seedBoss(sut, seedSnapshotId, monsterId);

      const error = await rejectedDatabaseError(
        sut.insert(bossSummon).values({ bossId, monsterId: 999_999, position: 0 }),
      );

      expect(error.code).toBe(PG_ERROR.FOREIGN_KEY_VIOLATION);
      expect(error.constraint).toBe('boss_summon_monster_id_monster_id_fk');
    });
  });

  describe('referential integrity', () => {
    it('should cascade a boss delete to its summon rows', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      const bossId = await seedBoss(sut, seedSnapshotId, monsterId);
      await sut.insert(bossSummon).values({ bossId, monsterId, position: 0 });

      await sut.delete(boss).where(eq(boss.id, bossId));

      expect(await sut.select().from(bossSummon)).toEqual([]);
    });

    it('should cascade a monster delete to the boss it is', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);
      const monsterId = await seedMonster(sut, seedSnapshotId);
      await seedBoss(sut, seedSnapshotId, monsterId);

      await sut.delete(monster).where(eq(monster.id, monsterId));

      expect(await sut.select().from(boss)).toEqual([]);
    });

    it('should reject a monster_id that references no monster row', async () => {
      const { sut } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(sut);

      const error = await rejectedDatabaseError(seedBoss(sut, seedSnapshotId, 999_999));

      expect(error.code).toBe(PG_ERROR.FOREIGN_KEY_VIOLATION);
      expect(error.constraint).toBe('boss_monster_id_monster_id_fk');
    });
  });
});
