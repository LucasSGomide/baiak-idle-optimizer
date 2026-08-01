import { Module } from '@nestjs/common';

import { BOSS_CATALOG_DAO } from '../../application/dao/boss-catalog.dao';
import { BossCatalogController } from '../../entry-point/http/controller/boss-catalog.controller';
import { DrizzleBossCatalogDao } from '../../infrastructure/dao/boss-catalog.drizzle.dao';

@Module({
  controllers: [BossCatalogController],
  providers: [{ provide: BOSS_CATALOG_DAO, useClass: DrizzleBossCatalogDao }],
})
export class BossCatalogModule {}
