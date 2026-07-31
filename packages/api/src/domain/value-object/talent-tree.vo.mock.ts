import type { SourceTalentTree } from '../../config/database/seeders/reference-source.type';
import { loadReferenceSources } from '../../config/database/seeders/reference-source.util';
import { talentNodeKindFromGameValue, TalentNodeKind } from './talent-node-kind.enum';
import { TalentNode, type TalentNodePropsType } from './talent-node.vo';
import { TalentTree, type TalentTreePropsType } from './talent-tree.vo';
import { Vocation, vocationFromCodeLetter } from './vocation.enum';

/**
 * A five-node stand-in for the Paladin tree, shaped to exercise the rules rather than the data: one
 * free root, a small gated behind it, two smalls that are alternative prerequisites, and a notable
 * gated behind either of them — which is what makes the ANY-of rule observable.
 *
 * Full cost is 1×(10·11/2) + 2×(5·6/2) + 2 × 3×(4·5/2) + 40 = 55 + 30 + 60 + 40 = 185.
 */
const defaultNodeProps: TalentNodePropsType[] = [
  {
    gameKey: 'p_might',
    name: 'Might',
    kind: TalentNodeKind.SMALL,
    cost: 1,
    maxRank: 10,
    requires: [],
  },
  {
    gameKey: 'p_marksman',
    name: 'Marksman',
    kind: TalentNodeKind.SMALL,
    cost: 2,
    maxRank: 5,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_divine_grace',
    name: 'Divine Grace',
    kind: TalentNodeKind.SMALL,
    cost: 3,
    maxRank: 4,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_crusader',
    name: 'Crusader',
    kind: TalentNodeKind.SMALL,
    cost: 3,
    maxRank: 4,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_zealot',
    name: 'Zealot',
    kind: TalentNodeKind.NOTABLE,
    cost: 40,
    maxRank: 1,
    requires: ['p_divine_grace', 'p_crusader'],
  },
];

export const MOCK_TREE_FULL_COST = 185;

export function mockTalentTreeVoFactory(overrides?: Partial<TalentTreePropsType>): {
  mockTalentTree: TalentTree;
} {
  return {
    mockTalentTree: TalentTree.create({
      vocation: Vocation.PALADIN,
      nodes: defaultNodeProps.map((props) => TalentNode.create(props)),
      ...overrides,
    }),
  };
}

/**
 * A real tree out of the committed `nodes.json`, keyed by its vocation letter.
 *
 * Two suites need the genuine data rather than the stand-in above — the full-tree cost totals and
 * the build code parity gate — and both are only meaningful against what the game actually ships.
 * Reading it here keeps one loader instead of a copy per suite.
 */
export function mockRealTalentTreeVoFactory(letter: string): { mockTalentTree: TalentTree } {
  const source = loadReferenceSources().talentTrees[letter] as SourceTalentTree;

  return {
    mockTalentTree: TalentTree.create({
      vocation: vocationFromCodeLetter(letter),
      nodes: Object.entries(source.nodes).map(([gameKey, node]) =>
        TalentNode.create({
          gameKey,
          name: node.name,
          kind: talentNodeKindFromGameValue(node.kind),
          cost: node.cost,
          maxRank: node.max,
          requires: node.req ?? [],
        }),
      ),
    }),
  };
}
