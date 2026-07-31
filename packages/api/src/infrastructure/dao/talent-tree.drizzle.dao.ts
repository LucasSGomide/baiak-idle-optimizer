import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { TalentTreeDao, TalentTreeNodeReadModel } from '../../application/dao/talent-tree.dao';
import type { VOCATION_VALUES } from '../../config/database/schemas/enums.schema';
import { talentNode } from '../../config/database/schemas/talent-node.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { Vocation } from '../../domain/value-object/vocation.enum';

@Injectable()
export class DrizzleTalentTreeDao implements TalentTreeDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  /**
   * Ordered by game key within a vocation because that is the build code's payload order — a caller
   * encoding a tree gets the ordering for free rather than re-deriving it.
   */
  async listNodes(vocation?: Vocation): Promise<TalentTreeNodeReadModel[]> {
    const rows = await this.handle
      .select({
        gameKey: talentNode.gameKey,
        vocation: talentNode.vocation,
        name: talentNode.name,
        tier: talentNode.tier,
        col: talentNode.col,
        kind: talentNode.kind,
        cost: talentNode.cost,
        maxRank: talentNode.maxRank,
        requires: talentNode.requires,
      })
      .from(talentNode)
      .where(
        vocation === undefined
          ? undefined
          : eq(talentNode.vocation, vocation as (typeof VOCATION_VALUES)[number]),
      )
      .orderBy(talentNode.vocation, talentNode.gameKey);

    return rows.map((row) => ({ ...row, vocation: row.vocation as Vocation }));
  }
}
