import { BadRequestException } from '@nestjs/common';

import type { SourceTalentTree } from '../../config/database/seeders/reference-source.type';
import { loadReferenceSources } from '../../config/database/seeders/reference-source.util';
import { FULL_UNLOCK_LEVEL } from './talent-tree.vo';
import {
  MOCK_TREE_FULL_COST,
  mockRealTalentTreeVoFactory,
  mockTalentTreeVoFactory,
} from './talent-tree.vo.mock';
import { Vocation } from './vocation.enum';

function makeSut() {
  const { mockTalentTree } = mockTalentTreeVoFactory();

  return { sut: mockTalentTree };
}

/**
 * The full-tree totals below are the simulator's own numbers, so a cost model that drifts from the
 * game fails here rather than in a build the user pays a respec for.
 */
const realTree = (letter: string) => mockRealTalentTreeVoFactory(letter).mockTalentTree;

describe('TalentTree', () => {
  describe('create', () => {
    it('should build an instance holding its vocation and nodes', () => {
      const { sut } = makeSut();

      expect(sut.vocation).toBe(Vocation.PALADIN);
      expect(sut.nodes).toHaveLength(5);
    });

    it('should throw when the tree has no nodes', () => {
      expect(() => mockTalentTreeVoFactory({ nodes: [] })).toThrow(BadRequestException);
    });

    it('should throw when two nodes share a game key', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();
      const [first] = mockTalentTree.nodes;

      expect(() => mockTalentTreeVoFactory({ nodes: [...mockTalentTree.nodes, first!] })).toThrow(
        BadRequestException,
      );
    });
  });

  describe('findNode', () => {
    it('should return the node with the given game key', () => {
      const { sut } = makeSut();

      expect(sut.findNode('p_zealot')?.name).toBe('Zealot');
    });

    it('should return undefined for a game key the tree does not hold', () => {
      const { sut } = makeSut();

      expect(sut.findNode('k_fury')).toBeUndefined();
    });
  });

  describe('fullCost', () => {
    it('should sum every node at its max rank', () => {
      const { sut } = makeSut();

      expect(sut.fullCost).toBe(MOCK_TREE_FULL_COST);
    });

    it.each([
      ['K', 4745],
      ['P', 4525],
      ['S', 4315],
      ['D', 4370],
      ['M', 4425],
    ])('should match the simulator’s full-tree cost for vocation %s', (letter, expected) => {
      expect(realTree(letter).fullCost).toBe(expected);
    });

    it('should agree with the full_tree_cost the extraction recorded for every tree', () => {
      const sources = loadReferenceSources();

      for (const letter of ['K', 'P', 'S', 'D', 'M']) {
        const source = sources.talentTrees[letter] as SourceTalentTree;

        expect(realTree(letter).fullCost).toBe(source.full_tree_cost);
      }
    });
  });

  describe('budgetForLevel', () => {
    it('should give one point per level', () => {
      const { sut } = makeSut();

      expect(sut.budgetForLevel(147)).toBe(147);
    });

    it('should give the whole tree when the level is F', () => {
      const { sut } = makeSut();

      expect(sut.budgetForLevel(FULL_UNLOCK_LEVEL)).toBe(MOCK_TREE_FULL_COST);
    });

    it.each([0, -1, 8.5])('should throw for the level %s', (level) => {
      const { sut } = makeSut();

      expect(() => sut.budgetForLevel(level)).toThrow(BadRequestException);
    });
  });
});
