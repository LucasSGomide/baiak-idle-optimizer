import { NotFoundException } from '@nestjs/common';

import { talentNodeKindFromGameValue } from '../../domain/value-object/talent-node-kind.enum';
import { TalentNode } from '../../domain/value-object/talent-node.vo';
import { TalentTree } from '../../domain/value-object/talent-tree.vo';
import type { Vocation } from '../../domain/value-object/vocation.enum';
import type { TalentTreeNodeReadModel } from '../dao/talent-tree.dao';

/**
 * Read models → the domain tree, so both talent read paths price and validate through the one cost
 * model in `TalentNode` rather than each re-deriving `cost × r(r+1)/2` from the raw rows. A second
 * copy of that formula is precisely the drift that produces builds the game rejects.
 */
export function toTalentTree(
  vocation: Vocation,
  nodes: ReadonlyArray<TalentTreeNodeReadModel>,
): TalentTree {
  if (nodes.length === 0) {
    throw new NotFoundException(
      `No talent tree is seeded for ${vocation} — run the reference seeder`,
    );
  }

  return TalentTree.create({
    vocation,
    nodes: nodes.map((node) =>
      TalentNode.create({
        gameKey: node.gameKey,
        name: node.name,
        kind: talentNodeKindFromGameValue(node.kind),
        cost: node.cost,
        maxRank: node.maxRank,
        requires: node.requires,
      }),
    ),
  });
}
