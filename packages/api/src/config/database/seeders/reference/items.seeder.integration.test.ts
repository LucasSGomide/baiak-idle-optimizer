import { asc, eq, sql } from 'drizzle-orm';

import { firstRow, IntegrationTestHarness } from '../../integration-test.harness';
import { item, itemAttr } from '../../schemas/item.schema';
import { monsterLoot } from '../../schemas/monster.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import { loadReferenceSources } from '../reference-source.loader';
import type { SeederContext } from '../static-data.seeder';
import { seedItems } from './items.seeder';
import { seedMonsters } from './monsters.seeder';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (sha256: string): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources, snapshotId: seedSnapshotId };
  };

  return { sut: seedItems, harness, db: harness.db, sources, contextFor };
}

async function itemByGameKey(db: Awaited<ReturnType<typeof makeSut>>['db'], gameKey: string) {
  return firstRow(await db.select().from(item).where(eq(item.gameKey, gameKey)));
}

describe('seedItems', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert 9,760 items and leave the count unchanged when re-run', async () => {
    const { sut, db, contextFor } = await makeSut();
    const first = await contextFor('a'.repeat(64));
    await sut(first);
    const attrCount = (await db.select({ count: sql<number>`count(*)::int` }).from(itemAttr))[0];

    const second = await contextFor('c'.repeat(64));
    await sut(second);

    expect(await db.select({ count: sql<number>`count(*)::int` }).from(item)).toEqual([
      { count: 9760 },
    ]);
    expect(await db.select({ count: sql<number>`count(*)::int` }).from(itemAttr)).toEqual([
      attrCount,
    ]);

    const goldCoin = await itemByGameKey(db, 'gold coin');
    expect(goldCoin.firstSeenSnapshotId).toBe(first.snapshotId);
    expect(goldCoin.lastSeenSnapshotId).toBe(second.snapshotId);
  }, 120_000);

  it('should keep the verbatim jsonb blocks and one attr row per numeric leaf', async () => {
    const { sut, db, sources, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const source = sources.items.items['moonlight nectar'];
    const row = await itemByGameKey(db, 'moonlight nectar');
    const attrs = await db
      .select({ attrKey: itemAttr.attrKey, value: itemAttr.value })
      .from(itemAttr)
      .where(eq(itemAttr.itemId, row.id))
      .orderBy(asc(itemAttr.attrKey));

    expect(row.bonus).toEqual(source?.bonus);
    expect(attrs).toContainEqual({ attrKey: 'bonus.lifeLeech', value: 8 });
    expect(attrs.filter((attr) => attr.attrKey.startsWith('bonus.'))).toHaveLength(
      Object.keys(source?.bonus ?? {}).length,
    );
  }, 120_000);

  it('should split imb and map vocs / elementalBond onto the enums', async () => {
    const { sut, db, sources, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const sword = await itemByGameKey(db, 'sword');
    const kusarigama = await itemByGameKey(db, 'amber kusarigama');
    const swordSource = sources.items.items['sword'];

    expect(sword.imbSlots).toBe(swordSource?.imb?.slots);
    expect(sword.imbCats).toEqual(swordSource?.imb?.cats);
    expect(kusarigama.elementalBond).toBe('physical');
    expect(sword.vocs).toEqual(swordSource?.vocs ?? null);
  }, 120_000);

  it('should read a sparse item back with only its three source fields and no attr rows', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const goldCoin = await itemByGameKey(db, 'gold coin');
    const attrs = await db.select().from(itemAttr).where(eq(itemAttr.itemId, goldCoin.id));

    expect(goldCoin).toMatchObject({ value: 1, color: '#e8c34a', abbr: 'GP' });
    expect(attrs).toHaveLength(0);

    const {
      id: _id,
      gameKey: _gameKey,
      value: _value,
      color: _color,
      abbr: _abbr,
      firstSeenSnapshotId: _first,
      lastSeenSnapshotId: _last,
      updatedAt: _updatedAt,
      ...rest
    } = goldCoin;
    expect(Object.values(rest).every((column) => column === null)).toBe(true);
  }, 120_000);

  it('should resolve every distinct monster_loot.item_key — 1,235/1,235, no orphans', async () => {
    const { sut, db, contextFor } = await makeSut();
    const context = await contextFor('a'.repeat(64));
    await seedMonsters(context);

    await sut(context);

    const distinctKeys = await db
      .selectDistinct({ itemKey: monsterLoot.itemKey })
      .from(monsterLoot);
    const resolved = await db
      .selectDistinct({ itemKey: monsterLoot.itemKey })
      .from(monsterLoot)
      .innerJoin(item, eq(item.gameKey, monsterLoot.itemKey));

    expect(distinctKeys).toHaveLength(1235);
    expect(resolved).toHaveLength(1235);
  }, 120_000);
});
