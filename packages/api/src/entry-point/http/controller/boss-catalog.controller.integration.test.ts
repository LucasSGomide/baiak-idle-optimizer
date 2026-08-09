import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import { IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../../config/database/schemas/game-snapshot.schema.integration.mock';
import { seedBosses } from '../../../config/database/seeders/reference/bosses.seeder';
import { seedItems } from '../../../config/database/seeders/reference/items.seeder';
import { seedMonsters } from '../../../config/database/seeders/reference/monsters.seeder';
import { loadReferenceSources } from '../../../config/database/seeders/reference-source.util';
import { BossCatalogModule } from '../../../config/modules/boss-catalog.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import { ItemType } from '../../../domain/value-object/item-type.enum';
import type { BossCatalogResponseDto } from '../dto/boss-catalog-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';

/**
 * Against the real `data/*.json` rather than a fixture, for the same reason the DAO's own
 * integration test is: the claims here — every loot item classified, exactly 3 of them both a wand
 * and a rod — are statements about the shipped catalog, and a fixture would assert them about
 * itself.
 */
async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ DATABASE_URL: harness.connectionUri })],
      }),
      DatabaseModule,
      BossCatalogModule,
    ],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness, db: harness.db };
}

async function seedCatalog(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const sources = loadReferenceSources();
  const { seedSnapshotId } = await seedGameSnapshotFactory(db, 'a'.repeat(64));
  const context = { db, sources, snapshotId: seedSnapshotId };

  await seedMonsters(context);
  await seedBosses(context);
  await seedItems(context);
}

async function getCatalog() {
  const { app, db } = await makeSut();
  await seedCatalog(db);

  const response = await app.inject({ method: 'GET', url: '/bosses' });

  return { response, body: response.json<BossCatalogResponseDto>(), app };
}

describe('BossCatalogController', () => {
  afterEach(async () => {
    const harness = await IntegrationTestSetup.getInstance();
    await harness.truncateAll();
  });

  describe('GET /bosses', () => {
    it('should classify every loot item, leaving none a filter cannot reach', async () => {
      const { response, body, app } = await getCatalog();

      expect(response.statusCode).toBe(200);
      expect(body.items.length).toBeGreaterThan(0);
      expect(body.items.filter((item) => item.itemTypes.length === 0)).toEqual([]);

      await app.close();
    });

    it('should split the wands the game ships into wands, rods, and the three that are both', async () => {
      const { body, app } = await getCatalog();

      const both = body.items.filter((item) => item.itemTypes.length > 1);

      expect(both.every((item) => item.itemTypes.includes(ItemType.ROD))).toBe(true);
      expect(both.every((item) => item.itemTypes.includes(ItemType.WAND))).toBe(true);
      // 36 boss-loot items are `wt=wand`: 17 druid-only, 16 sorcerer-only, 3 usable by both.
      expect(both).toHaveLength(3);

      await app.close();
    });

    it('should classify a druid’s wand as a rod, since the catalog has no rod type of its own', async () => {
      const { body, app } = await getCatalog();

      const rod = body.items.find((item) => item.gameKey === 'falcon rod');

      expect(rod?.wt).toBe('wand');
      expect(rod?.itemTypes).toEqual([ItemType.ROD]);

      await app.close();
    });

    it('should classify the items carrying no slot as sellable — the coins and materials', async () => {
      const { body, app } = await getCatalog();

      const sellable = body.items.filter((item) => item.itemTypes.includes(ItemType.SELLABLE));

      expect(sellable.every((item) => item.slot === null)).toBe(true);
      expect(body.items.find((item) => item.gameKey === 'gold coin')?.itemTypes).toEqual([
        ItemType.SELLABLE,
      ]);

      await app.close();
    });
  });
});
