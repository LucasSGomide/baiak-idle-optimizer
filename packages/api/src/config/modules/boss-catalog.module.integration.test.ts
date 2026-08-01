import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import type { BossCatalogDao } from '../../application/dao/boss-catalog.dao';
import { BOSS_CATALOG_DAO } from '../../application/dao/boss-catalog.dao';
import { DrizzleBossCatalogDao } from '../../infrastructure/dao/boss-catalog.drizzle.dao';
import { IntegrationTestSetup } from '../database/integration-test.setup';
import { BossCatalogModule } from './boss-catalog.module';
import { DatabaseModule } from './database.module';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            CAPTURE_STORAGE_ROOT: '/any-capture-root',
            CAPTURE_TEMP_ROOT: '/any-capture-temp-root',
          }),
        ],
      }),
      DatabaseModule,
      BossCatalogModule,
    ],
  }).compile();

  return { module };
}

describe('BossCatalogModule', () => {
  it('should resolve the boss catalog token to the Drizzle DAO', async () => {
    const { module } = await makeSut();

    const sut = module.get<BossCatalogDao>(BOSS_CATALOG_DAO);

    expect(sut).toBeInstanceOf(DrizzleBossCatalogDao);

    await module.close();
  });
});
