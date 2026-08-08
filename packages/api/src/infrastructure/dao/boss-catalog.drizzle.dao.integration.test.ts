import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { loadReferenceSources } from '../../config/database/seeders/reference-source.util';
import { seedBosses } from '../../config/database/seeders/reference/bosses.seeder';
import { seedItems } from '../../config/database/seeders/reference/items.seeder';
import { seedMonsters } from '../../config/database/seeders/reference/monsters.seeder';
import { Element } from '../../domain/value-object/element.enum';
import { DrizzleBossCatalogDao } from './boss-catalog.drizzle.dao';

/**
 * Runs against the real `data/bosses.json`, not a fixture: the counts in the acceptance criteria
 * (96 bosses, 7 resists each, 4 summons) are statements about the shipped catalog, and a fixture
 * would assert them about itself.
 */
async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const sources = loadReferenceSources();
  const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, 'a'.repeat(64));
  const context = { db: harness.db, sources, snapshotId: seedSnapshotId };

  await seedMonsters(context);
  await seedBosses(context);
  await seedItems(context);

  return { sut: new DrizzleBossCatalogDao(harness.db), harness };
}

describe('DrizzleBossCatalogDao', () => {
  afterEach(async () => {
    const harness = await IntegrationTestSetup.getInstance();
    await harness.truncateAll();
  });

  it('should return all 96 seeded bosses in one read', async () => {
    const { sut } = await makeSut();

    expect(await sut.listBosses()).toHaveLength(96);
  });

  it('should order the catalog by min level, the order the grid renders in', async () => {
    const { sut } = await makeSut();

    const levels = (await sut.listBosses()).map((row) => row.minLevel);

    expect(levels.every((level, index) => index === 0 || level >= (levels[index - 1] ?? 0))).toBe(
      true,
    );
    expect([levels.at(0), levels.at(-1)]).toEqual([5, 340]);
  });

  it('should give every boss exactly seven resist entries, one per element', async () => {
    const { sut } = await makeSut();

    const rows = await sut.listBosses();

    expect(rows.every((row) => row.resists.length === 7)).toBe(true);
    expect(new Set(rows[0]?.resists.map((resist) => resist.element))).toEqual(
      new Set(Object.values(Element)),
    );
  });

  it('should order every boss’s loot rarest first', async () => {
    const { sut } = await makeSut();

    const rows = await sut.listBosses();
    const outOfOrder = rows.filter((row) =>
      row.loot.some(
        (entry, index) => index > 0 && entry.chance < (row.loot[index - 1]?.chance ?? 0),
      ),
    );

    expect(outOfOrder).toEqual([]);
  });

  it('should break Dragon Pack’s seven-way tie at 600 by item key', async () => {
    const { sut } = await makeSut();

    const dragonPack = (await sut.listBosses()).find((row) => row.gameKey === 'dragon_pack');
    const rarest = dragonPack?.loot.filter((entry) => entry.chance === 600) ?? [];

    expect(rarest.map((entry) => entry.itemKey)).toEqual([
      'arcane dragon robe',
      'dauntless dragon scale armor',
      "herald's insignia",
      "herald's wings",
      'merudri battle mail',
      'mystical dragon robe',
      'unerring dragon scale armor',
    ]);
  });

  it('should return Oberon’s base HP unscaled and both his summons in source order', async () => {
    const { sut } = await makeSut();

    const oberon = (await sut.listBosses()).find((row) => row.gameKey === 'grand_master_oberon');

    expect(oberon?.baseHp).toBe(60_000);
    expect(oberon?.summonCount).toBe(4);
    expect(oberon?.summons.map((summon) => summon.gameKey)).toEqual([
      'falcon_knight',
      'falcon_paladin',
    ]);
  });

  it('should give the 93 bosses that summon nothing an empty list, never a missing field', async () => {
    const { sut } = await makeSut();

    const rows = await sut.listBosses();

    expect(rows.filter((row) => row.summons.length > 0)).toHaveLength(3);
    expect(rows.every((row) => Array.isArray(row.summons))).toBe(true);
  });

  describe('listLootItems', () => {
    it('should resolve every loot key the bosses reference, with none left over', async () => {
      const { sut } = await makeSut();

      const [bosses, items] = await Promise.all([sut.listBosses(), sut.listLootItems()]);
      const dropped = new Set(bosses.flatMap((row) => row.loot.map((entry) => entry.itemKey)));
      const resolved = new Set(items.map((row) => row.gameKey));

      expect([...dropped].filter((key) => !resolved.has(key))).toEqual([]);
      expect(resolved.size).toBe(dropped.size);
    });

    it('should return an item dropped by more than one boss exactly once', async () => {
      const { sut } = await makeSut();

      const items = await sut.listLootItems();
      const keys = items.map((row) => row.gameKey);

      // `gold coin` is on nearly every table — if the read fanned out, it would be here 90+ times.
      expect(keys.filter((key) => key === 'gold coin')).toHaveLength(1);
      expect(new Set(keys).size).toBe(keys.length);
    });

    it('should order by game key, identically across two reads', async () => {
      const { sut } = await makeSut();

      const [first, second] = await Promise.all([sut.listLootItems(), sut.listLootItems()]);
      const keys = first.map((row) => row.gameKey);

      expect(keys).toEqual([...keys].sort());
      expect(second.map((row) => row.gameKey)).toEqual(keys);
    });

    it('should carry every flattened attribute of an item that has them', async () => {
      const { sut } = await makeSut();

      const shield = (await sut.listLootItems()).find((row) => row.gameKey === 'falcon shield');

      expect(shield?.slot).toBe('shield');
      expect(shield?.attrs.length).toBeGreaterThan(0);
      expect(shield?.attrs.every((attr) => attr.key.includes('.'))).toBe(true);
    });

    it('should leave a plain material’s stat fields null rather than zero', async () => {
      const { sut } = await makeSut();

      const coin = (await sut.listLootItems()).find((row) => row.gameKey === 'gold coin');

      expect(coin?.value).not.toBeNull();
      expect([coin?.slot, coin?.tier, coin?.vocs, coin?.level, coin?.atk, coin?.def]).toEqual([
        null,
        null,
        null,
        null,
        null,
        null,
      ]);
      expect(coin?.attrs).toEqual([]);
    });
  });
});
