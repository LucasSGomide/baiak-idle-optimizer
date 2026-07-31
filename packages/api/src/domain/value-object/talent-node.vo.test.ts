import { BadRequestException } from '@nestjs/common';

import { TalentNodeKind } from './talent-node-kind.enum';
import { TalentNode, type TalentNodePropsType } from './talent-node.vo';

function makeSut(props?: { overrides?: Partial<TalentNodePropsType> }) {
  const mockProps: TalentNodePropsType = {
    gameKey: 'p_might',
    name: 'Might',
    kind: TalentNodeKind.SMALL,
    cost: 2,
    maxRank: 10,
    requires: [],
    ...props?.overrides,
  };

  const sut = TalentNode.create(mockProps);

  return { sut, mockProps };
}

describe('TalentNode', () => {
  describe('create', () => {
    it('should build an instance with the given properties', () => {
      const { sut, mockProps } = makeSut();

      expect(sut.gameKey).toBe(mockProps.gameKey);
      expect(sut.name).toBe(mockProps.name);
      expect(sut.kind).toBe(TalentNodeKind.SMALL);
      expect(sut.cost).toBe(mockProps.cost);
      expect(sut.maxRank).toBe(mockProps.maxRank);
      expect(sut.requires).toEqual([]);
    });

    it('should throw when the game key is empty', () => {
      expect(() => makeSut({ overrides: { gameKey: '' } })).toThrow(BadRequestException);
    });

    it.each([0, -1, 1.5])('should throw when the cost is %s', (cost) => {
      expect(() => makeSut({ overrides: { cost } })).toThrow(BadRequestException);
    });

    it.each([0, -1, 2.5])('should throw when the max rank is %s', (maxRank) => {
      expect(() => makeSut({ overrides: { maxRank } })).toThrow(BadRequestException);
    });
  });

  describe('costAtRank', () => {
    it.each([
      [1, 2],
      [2, 6],
      [3, 12],
      [10, 110],
    ])('should charge a small at rank %s the triangular cost %s', (rank, expected) => {
      const { sut } = makeSut();

      expect(sut.costAtRank(rank)).toBe(expected);
    });

    it.each([0, -1])('should charge nothing at rank %s', (rank) => {
      const { sut } = makeSut();

      expect(sut.costAtRank(rank)).toBe(0);
    });

    it('should charge a notable its flat cost at rank 1 and nothing at rank 0', () => {
      const { sut } = makeSut({
        overrides: { kind: TalentNodeKind.NOTABLE, cost: 40, maxRank: 1 },
      });

      expect(sut.costAtRank(1)).toBe(40);
      expect(sut.costAtRank(0)).toBe(0);
    });

    it('should price a rank above the max rather than clamping it — reporting that is the allocation’s job', () => {
      const { sut } = makeSut();

      expect(sut.costAtRank(11)).toBe(132);
    });
  });

  describe('fullCost', () => {
    it('should cost a small its cumulative price at max rank', () => {
      const { sut } = makeSut();

      expect(sut.fullCost).toBe(110);
    });

    it('should cost a notable its flat price', () => {
      const { sut } = makeSut({
        overrides: { kind: TalentNodeKind.NOTABLE, cost: 40, maxRank: 1 },
      });

      expect(sut.fullCost).toBe(40);
    });
  });
});
