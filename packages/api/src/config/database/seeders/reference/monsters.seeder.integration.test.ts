import { eq, sql } from 'drizzle-orm';

import { firstRow, IntegrationTestHarness } from '../../integration-test.harness';
import { monster, monsterLoot, monsterResist } from '../../schemas/monster.schema';
import { resistConflict } from '../../schemas/resist-conflict.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import { loadReferenceSources } from '../reference-source.loader';
import type { SeederContext } from '../static-data.seeder';
import { seedMonsters } from './monsters.seeder';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (sha256: string): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources, snapshotId: seedSnapshotId };
  };

  return { sut: seedMonsters, harness, db: harness.db, sources, contextFor };
}

async function dragonId(db: Awaited<ReturnType<typeof makeSut>>['db']): Promise<number> {
  return firstRow(
    await db.select({ id: monster.id }).from(monster).where(eq(monster.gameKey, 'dragon')),
  ).id;
}

describe('seedMonsters', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert 276 monsters with exactly seven resist rows each', async () => {
    const { sut, db, contextFor } = await makeSut();

    await sut(await contextFor('a'.repeat(64)));

    const monsters = await db.select().from(monster);
    const counts = await db
      .select({ monsterId: monsterResist.monsterId, count: sql<number>`count(*)::int` })
      .from(monsterResist)
      .groupBy(monsterResist.monsterId);

    expect(monsters).toHaveLength(276);
    expect(counts).toHaveLength(276);
    expect(counts.every((row) => row.count === 7)).toBe(true);
  });

  it('should read the dragon fire resist back as 0 — the OVERRIDE resolution', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const row = firstRow(
      await db
        .select()
        .from(monsterResist)
        .where(
          sql`${monsterResist.monsterId} = ${await dragonId(db)} AND ${monsterResist.element} = 'fire'`,
        ),
    );

    expect(row.value).toBe(0);
  });

  it('should record the dragon fire 100 BASE drop, and 60 monsters with at least one conflict', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const dragonConflicts = await db
      .select()
      .from(resistConflict)
      .where(eq(resistConflict.monsterId, await dragonId(db)));
    const conflictedMonsters = await db
      .selectDistinct({ monsterId: resistConflict.monsterId })
      .from(resistConflict);

    expect(dragonConflicts).toEqual([expect.objectContaining({ element: 'fire', baseValue: 100 })]);
    expect(conflictedMonsters).toHaveLength(60);
  });

  it('should keep every entry of a loot list that repeats an item, distinguished by entry_index', async () => {
    const { sut, db, sources, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    // nightmare_beast lists `piggy bank` twice in the source; both rows must survive.
    const beastId = firstRow(
      await db
        .select({ id: monster.id })
        .from(monster)
        .where(eq(monster.gameKey, 'nightmare_beast')),
    ).id;
    const rows = await db
      .select()
      .from(monsterLoot)
      .where(sql`${monsterLoot.monsterId} = ${beastId} AND ${monsterLoot.itemKey} = 'piggy bank'`);
    const sourceEntries = sources.monsters.monsters['nightmare_beast']?.loot?.filter(
      (entry) => entry.name === 'piggy bank',
    );

    expect(sourceEntries?.length).toBeGreaterThan(1);
    expect(rows).toHaveLength(sourceEntries?.length ?? 0);
    expect(new Set(rows.map((row) => row.entryIndex)).size).toBe(rows.length);
  });

  it('should leave the same counts and no duplicates when re-run', async () => {
    const { sut, db, contextFor } = await makeSut();
    const first = await contextFor('a'.repeat(64));
    await sut(first);
    const before = {
      monsters: (await db.select().from(monster)).length,
      resists: (await db.select().from(monsterResist)).length,
      loot: (await db.select().from(monsterLoot)).length,
      conflicts: (await db.select().from(resistConflict)).length,
    };

    const second = await contextFor('c'.repeat(64));
    await sut(second);

    expect({
      monsters: (await db.select().from(monster)).length,
      resists: (await db.select().from(monsterResist)).length,
      loot: (await db.select().from(monsterLoot)).length,
      conflicts: (await db.select().from(resistConflict)).length,
    }).toEqual(before);

    const dragon = firstRow(await db.select().from(monster).where(eq(monster.gameKey, 'dragon')));
    expect(dragon.firstSeenSnapshotId).toBe(first.snapshotId);
    expect(dragon.lastSeenSnapshotId).toBe(second.snapshotId);
  });
});
