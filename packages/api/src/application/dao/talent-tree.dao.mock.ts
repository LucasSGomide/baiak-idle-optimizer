import { Vocation } from '../../domain/value-object/vocation.enum';
import type { TalentTreeDao, TalentTreeNodeReadModel } from './talent-tree.dao';

/**
 * The read-model twin of `talent-tree.vo.mock.ts`'s stand-in Paladin tree — same five nodes, same
 * game keys, so a use-case test and a domain test are talking about the same build.
 */
export const mockTalentTreeNodes: TalentTreeNodeReadModel[] = [
  {
    gameKey: 'p_crusader',
    vocation: Vocation.PALADIN,
    name: 'Crusader',
    tier: 1,
    col: 2,
    kind: 'small',
    cost: 3,
    maxRank: 4,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_divine_grace',
    vocation: Vocation.PALADIN,
    name: 'Divine Grace',
    tier: 1,
    col: 1,
    kind: 'small',
    cost: 3,
    maxRank: 4,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_marksman',
    vocation: Vocation.PALADIN,
    name: 'Marksman',
    tier: 1,
    col: 0,
    kind: 'small',
    cost: 2,
    maxRank: 5,
    requires: ['p_might'],
  },
  {
    gameKey: 'p_might',
    vocation: Vocation.PALADIN,
    name: 'Might',
    tier: 0,
    col: 1,
    kind: 'small',
    cost: 1,
    maxRank: 10,
    requires: [],
  },
  {
    gameKey: 'p_zealot',
    vocation: Vocation.PALADIN,
    name: 'Zealot',
    tier: 2,
    col: 1,
    kind: 'notable',
    cost: 40,
    maxRank: 1,
    requires: ['p_divine_grace', 'p_crusader'],
  },
];

export function mockTalentTreeDaoFactory(nodes: TalentTreeNodeReadModel[] = mockTalentTreeNodes) {
  const mockTalentTreeDao: jest.Mocked<TalentTreeDao> = {
    listNodes: jest.fn().mockResolvedValue(nodes),
  };

  return { mockTalentTreeDao, mockTalentTreeNodes: nodes };
}
