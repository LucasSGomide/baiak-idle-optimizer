import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

import { BOSS_CATALOG_DAO, type BossCatalogDao } from '../../../application/dao/boss-catalog.dao';
import { BossCatalogResponseDto } from '../dto/boss-catalog-response.dto';
import { toBossCatalogResponse } from '../mapper/boss-catalog.mapper';

/**
 * The 96 standalone bosses — not the stage bosses, which are ordinary spawns of their own hunt and
 * reachable through the target catalog. Read-only reference browsing: no capture, no planner.
 */
@ApiTags('bosses')
@Controller('bosses')
export class BossCatalogController {
  // The explicit @Inject keeps the token a value import — `import type` would erase the
  // constructor metadata Nest resolves the dependency from.
  constructor(@Inject(BOSS_CATALOG_DAO) private readonly bossCatalogDao: BossCatalogDao) {}

  /**
   * A pure pass-through of the DAO read plus the two derivations the domain owns — no composition
   * over the result, so no `application/read` use case earns its keep (architecture-api.md).
   */
  @Get()
  @ApiOperation({
    summary: 'Every standalone boss, with its stats, resists, loot and summons',
    description:
      'All 96 in one response — the screen filters and sorts in memory. Effective HP is the base ' +
      'HP the bundle states times a single named factor; base HP ships alongside it. Every item ' +
      'any of them drops ships once in `items`, keyed by the loot row’s `itemKey`.',
  })
  @ApiOkResponse({ type: BossCatalogResponseDto })
  async bosses(): Promise<BossCatalogResponseDto> {
    const [bosses, lootItems] = await Promise.all([
      this.bossCatalogDao.listBosses(),
      this.bossCatalogDao.listLootItems(),
    ]);

    return toBossCatalogResponse(bosses, lootItems);
  }
}
