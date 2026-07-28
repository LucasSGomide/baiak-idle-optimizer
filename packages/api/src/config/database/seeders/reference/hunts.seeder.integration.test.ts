import { asc, eq } from 'drizzle-orm';

import { firstRow, IntegrationTestHarness } from '../../integration-test.harness';
import { hunt, huntMonster } from '../../schemas/hunt.schema';
import { monster } from '../../schemas/monster.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import type { ReferenceSources } from '../reference-source.type';
import { loadReferenceSources } from '../reference-source.util';
import type { SeederContext } from '../static-data.seeder';
import { seedMonsters } from './monsters.seeder';
import { seedHunts } from './hunts.seeder';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (
    sha256: string,
    contextSources: ReferenceSources = sources,
  ): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources: contextSources, snapshotId: seedSnapshotId };
  };

  /** Hunts can only run over an existing monster catalog. */
  const seededContext = async (sha256: string): Promise<SeederContext> => {
    const context = await contextFor(sha256);
    await seedMonsters(context);

    return context;
  };

  return { sut: seedHunts, harness, db: harness.db, sources, contextFor, seededContext };
}

async function huntByGameKey(db: Awaited<ReturnType<typeof makeSut>>['db'], gameKey: string) {
  return firstRow(await db.select().from(hunt).where(eq(hunt.gameKey, gameKey)));
}

describe('seedHunts', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert 60 hunts carrying the source scalar fields', async () => {
    const { sut, db, sources, seededContext } = await makeSut();

    await sut(await seededContext('a'.repeat(64)));

    const rows = await db.select().from(hunt);
    const trollCave = firstRow(rows.filter((row) => row.gameKey === 'troll-cave'));
    const source = sources.hunts.hunts.find((entry) => entry.id === 'troll-cave');

    expect(rows).toHaveLength(60);
    expect(trollCave).toMatchObject({
      name: source?.name,
      minLevel: source?.minLevel,
      maxAlive: source?.maxAlive,
      spawnMs: source?.spawnMs,
    });
  });

  it('should give troll-cave two unweighted spawn rows resolving to troll and swamp_troll', async () => {
    const { sut, db, seededContext } = await makeSut();
    await sut(await seededContext('a'.repeat(64)));

    const trollCave = await huntByGameKey(db, 'troll-cave');
    const rows = await db
      .select({
        position: huntMonster.position,
        weight: huntMonster.weight,
        monsterKey: monster.gameKey,
      })
      .from(huntMonster)
      .innerJoin(monster, eq(monster.id, huntMonster.monsterId))
      .where(eq(huntMonster.huntId, trollCave.id))
      .orderBy(asc(huntMonster.position));

    expect(rows).toEqual([
      { position: 0, weight: null, monsterKey: 'troll' },
      { position: 1, weight: null, monsterKey: 'swamp_troll' },
    ]);
  });

  it('should carry the giant-spider weights 55, 30, 15 in source order', async () => {
    const { sut, db, seededContext } = await makeSut();
    await sut(await seededContext('a'.repeat(64)));

    const giantSpider = await huntByGameKey(db, 'giant-spider');
    const rows = await db
      .select({ weight: huntMonster.weight })
      .from(huntMonster)
      .where(eq(huntMonster.huntId, giantSpider.id))
      .orderBy(asc(huntMonster.position));

    expect(rows.map((row) => row.weight)).toEqual([55, 30, 15]);
  });

  it('should resolve bossKey to boss_monster_id, leaving hunts without one null', async () => {
    const { sut, db, sources, seededContext } = await makeSut();
    await sut(await seededContext('a'.repeat(64)));

    const elfLair = await huntByGameKey(db, 'elf-lair');
    const bossMonster = firstRow(
      await db
        .select()
        .from(monster)
        .where(eq(monster.id, elfLair.bossMonsterId as number)),
    );
    const rows = await db.select().from(hunt);
    const sourceBossCount = sources.hunts.hunts.filter((entry) => entry.bossKey).length;

    expect(bossMonster.gameKey).toBe('elf_scout');
    expect(rows.filter((row) => row.bossMonsterId !== null)).toHaveLength(sourceBossCount);
  });

  it('should fail the run on an unknown monster game key instead of inserting a partial hunt', async () => {
    const { sut, db, sources, contextFor } = await makeSut();
    const broken = structuredClone(sources);
    const trollCave = broken.hunts.hunts.find((entry) => entry.id === 'troll-cave');
    trollCave?.monsters.push('monster_that_does_not_exist');
    const context = await contextFor('a'.repeat(64), broken);
    await seedMonsters(context);

    await expect(sut(context)).rejects.toThrow('monster_that_does_not_exist');

    expect(await db.select().from(huntMonster)).toHaveLength(0);
  });

  it('should leave 60 hunts and no duplicate spawn rows when re-run', async () => {
    const { sut, db, seededContext } = await makeSut();
    const first = await seededContext('a'.repeat(64));
    await sut(first);
    const spawnCount = (await db.select().from(huntMonster)).length;

    const second = await seededContext('c'.repeat(64));
    await sut(second);

    expect(await db.select().from(hunt)).toHaveLength(60);
    expect(await db.select().from(huntMonster)).toHaveLength(spawnCount);

    const trollCave = await huntByGameKey(db, 'troll-cave');
    expect(trollCave.firstSeenSnapshotId).toBe(first.snapshotId);
    expect(trollCave.lastSeenSnapshotId).toBe(second.snapshotId);
  });
});
