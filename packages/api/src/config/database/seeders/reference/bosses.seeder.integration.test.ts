import { asc, eq } from 'drizzle-orm';

import { firstRow, IntegrationTestSetup } from '../../integration-test.setup';
import { boss, bossSummon } from '../../schemas/boss.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import { monster } from '../../schemas/monster.schema';
import type { ReferenceSources } from '../reference-source.type';
import { loadReferenceSources } from '../reference-source.util';
import type { SeederContext } from '../static-data.seeder';
import { seedBosses } from './bosses.seeder';
import { seedMonsters } from './monsters.seeder';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (
    sha256: string,
    contextSources: ReferenceSources = sources,
  ): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources: contextSources, snapshotId: seedSnapshotId };
  };

  /** Bosses can only run over an existing monster catalog — both FKs point at monster rows. */
  const seededContext = async (sha256: string): Promise<SeederContext> => {
    const context = await contextFor(sha256);
    await seedMonsters(context);

    return context;
  };

  return { sut: seedBosses, harness, db: harness.db, sources, contextFor, seededContext };
}

async function bossByGameKey(db: Awaited<ReturnType<typeof makeSut>>['db'], gameKey: string) {
  return firstRow(await db.select().from(boss).where(eq(boss.gameKey, gameKey)));
}

describe('seedBosses', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert 96 bosses carrying the source min level and rarity', async () => {
    const { sut, db, seededContext } = await makeSut();

    await sut(await seededContext('a'.repeat(64)));

    const rows = await db.select().from(boss);

    expect(rows).toHaveLength(96);
    expect(await bossByGameKey(db, 'grand_master_oberon')).toMatchObject({
      minLevel: 100,
      rarity: 'archfoe',
      summonCount: 4,
    });
  });

  it('should point every boss at the monster whose game key equals its bossKey', async () => {
    const { sut, db, seededContext } = await makeSut();
    await sut(await seededContext('a'.repeat(64)));

    const rows = await db
      .select({ bossKey: boss.gameKey, monsterKey: monster.gameKey })
      .from(boss)
      .innerJoin(monster, eq(monster.id, boss.monsterId));

    expect(rows).toHaveLength(96);
    expect(rows.every((row) => row.bossKey === row.monsterKey)).toBe(true);
  });

  it('should write 4 summon rows across the 3 bosses that declare summons', async () => {
    const { sut, db, seededContext } = await makeSut();
    await sut(await seededContext('a'.repeat(64)));

    const oberon = await bossByGameKey(db, 'grand_master_oberon');
    const oberonSummons = await db
      .select({ position: bossSummon.position, monsterKey: monster.gameKey })
      .from(bossSummon)
      .innerJoin(monster, eq(monster.id, bossSummon.monsterId))
      .where(eq(bossSummon.bossId, oberon.id))
      .orderBy(asc(bossSummon.position));

    expect(await db.select().from(bossSummon)).toHaveLength(4);
    expect(oberonSummons).toEqual([
      { position: 0, monsterKey: 'falcon_knight' },
      { position: 1, monsterKey: 'falcon_paladin' },
    ]);
  });

  it('should leave summon_count null on a boss the source gives no count for', async () => {
    const { sut, db, seededContext } = await makeSut();
    await sut(await seededContext('a'.repeat(64)));

    const rows = await db.select().from(boss);

    expect(rows.filter((row) => row.summonCount !== null)).toHaveLength(3);
  });

  it('should fail the run on an unknown boss key instead of inserting a partial boss', async () => {
    const { sut, db, sources, contextFor } = await makeSut();
    const broken = structuredClone(sources);
    broken.bosses.bosses.push({
      id: 'ghost',
      name: 'Ghost',
      minLevel: 1,
      bossKey: 'monster_that_does_not_exist',
      rarity: 'bane',
    });
    const context = await contextFor('a'.repeat(64), broken);
    await seedMonsters(context);

    await expect(sut(context)).rejects.toThrow('monster_that_does_not_exist');

    expect(await db.select().from(boss)).toHaveLength(0);
  });

  it('should leave 96 bosses and no duplicate summon rows when re-run', async () => {
    const { sut, db, seededContext } = await makeSut();
    const first = await seededContext('a'.repeat(64));
    await sut(first);

    const second = await seededContext('c'.repeat(64));
    await sut(second);

    expect(await db.select().from(boss)).toHaveLength(96);
    expect(await db.select().from(bossSummon)).toHaveLength(4);

    const oberon = await bossByGameKey(db, 'grand_master_oberon');
    expect(oberon.firstSeenSnapshotId).toBe(first.snapshotId);
    expect(oberon.lastSeenSnapshotId).toBe(second.snapshotId);
  });
});
