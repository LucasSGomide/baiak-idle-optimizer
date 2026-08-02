import { Inject, Injectable, NotFoundException } from '@nestjs/common';

import { BuildCode } from '../../domain/value-object/build-code.vo';
import type { TalentRanksType } from '../../domain/value-object/talent-allocation.vo';
import type { TalentLevelType } from '../../domain/value-object/talent-tree.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import { TALENT_TREE_DAO, type TalentTreeDao } from '../dao/talent-tree.dao';
import { toTalentTree } from './talent-tree.mapper';

export type ImportedBuildType = {
  vocation: Vocation;
  /** The level the code carries, or `F` when it encodes a full unlock. */
  level: TalentLevelType;
  /** What that level affords — the tree's full cost when the level is `F`. */
  budget: number;
  ranks: TalentRanksType;
};

/**
 * Decodes a `BT1-` string back into a build.
 *
 * Export has always emitted one and `BuildCode.parse` has always been able to read one, but nothing
 * exposed the decoding — so a build could leave the app and never come back. This is that half.
 *
 * **The code needs no path parameter.** It carries the vocation letter and the level itself, which
 * is exactly why `parse` reads the header without a tree: the vocation is what tells this use case
 * which tree to load before the payload can be expanded against it.
 *
 * There is no `saved_build` table and there will not be one. The code **is** the save format.
 */
@Injectable()
export class ImportBuildCodeUseCase {
  constructor(@Inject(TALENT_TREE_DAO) private readonly talentTreeDao: TalentTreeDao) {}

  async execute(code: string): Promise<ImportedBuildType> {
    // Throws a 400 naming `BUILD_CODE_FORMAT` on anything malformed — the vocation letter, the
    // level field and the payload alphabet are all checked here, before any query runs.
    const buildCode = BuildCode.parse(code);

    const rows = await this.talentTreeDao.listNodes(buildCode.vocation);

    if (rows.length === 0) {
      throw new NotFoundException(`No talent tree is seeded for ${buildCode.vocation}`);
    }

    const tree = toTalentTree(buildCode.vocation, rows);

    // Rejects an over-max digit rather than clamping it: the game would not sell that rank, so a
    // code carrying one is wrong, and quietly lowering it hands back a build nobody asked for.
    const allocation = buildCode.toAllocation(tree);

    return {
      vocation: buildCode.vocation,
      level: buildCode.level,
      // Only the tree knows what "all points unlocked" costs, so `F` is resolved here rather than
      // guessed at the edge.
      budget: tree.budgetForLevel(buildCode.level),
      ranks: allocation.ranks,
    };
  }
}
