import { BadRequestException } from '@nestjs/common';

import { BuildCode } from './build-code.vo';
import { TalentAllocation, type TalentRanksType } from './talent-allocation.vo';
import { TalentNodeKind } from './talent-node-kind.enum';
import { TalentNode } from './talent-node.vo';
import { FULL_UNLOCK_LEVEL } from './talent-tree.vo';
import { mockRealTalentTreeVoFactory, mockTalentTreeVoFactory } from './talent-tree.vo.mock';
import { Vocation } from './vocation.enum';

/**
 * A code the simulator itself exported, from `buildcode.py`'s `KNOWN_GOOD` — it corresponds to
 * `docs/knowledge-base/builds/ed-163-damage-heal-duo.md`. This is the acceptance gate for the whole talent domain: node
 * ordering, the tree data and the encoder all have to be right for it to round-trip byte for byte,
 * and only a passing gate justifies retiring the Python.
 */
const KNOWN_GOOD_CODE = 'BT1-D147-0300103000100100004022004800003000003';
const KNOWN_GOOD_RANKS: TalentRanksType = {
  d_nature: 8,
  d_winterheart: 3,
  d_ice: 4,
  d_earth: 3,
  d_mending: 4,
  d_lifebloom: 2,
  d_grove: 1,
  d_bark: 3,
  d_leech: 2,
  d_spring: 3,
  d_frostbite: 1,
  d_crit: 1,
};

function makeSut(props?: { overrides?: TalentRanksType }) {
  const { mockTalentTree } = mockTalentTreeVoFactory();

  const mockRanks: TalentRanksType = props?.overrides ?? { p_might: 3, p_crusader: 1 };

  const sut = BuildCode.fromAllocation(mockTalentTree, 40, TalentAllocation.create(mockRanks));

  return { sut, mockRanks, mockTalentTree };
}

describe('BuildCode', () => {
  describe('the simulator parity gate', () => {
    it('should reproduce the known-good exported code byte for byte', () => {
      const { mockTalentTree } = mockRealTalentTreeVoFactory('D');

      const sut = BuildCode.fromAllocation(
        mockTalentTree,
        147,
        TalentAllocation.create(KNOWN_GOOD_RANKS),
      );

      expect(sut.value).toBe(KNOWN_GOOD_CODE);
    });

    it('should decode the known-good code back into exactly its twelve ranked nodes', () => {
      const { mockTalentTree } = mockRealTalentTreeVoFactory('D');

      const allocation = BuildCode.parse(KNOWN_GOOD_CODE).toAllocation(mockTalentTree);

      expect(allocation.ranks).toEqual(KNOWN_GOOD_RANKS);
      expect(Object.keys(allocation.ranks)).toHaveLength(12);
    });
  });

  describe('fromAllocation', () => {
    it('should emit one hex digit per node in game key order, with trailing zeros stripped', () => {
      // p_crusader 1, p_divine_grace 0, p_marksman 0, p_might 3, p_zealot 0 → "10030" → "1003".
      const { sut } = makeSut();

      expect(sut.payload).toBe('1003');
      expect(sut.value).toBe('BT1-P40-1003');
    });

    it('should emit an empty payload for an allocation that spends nothing', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      const sut = BuildCode.fromAllocation(mockTalentTree, 1, TalentAllocation.empty());

      expect(sut.payload).toBe('');
      expect(sut.value).toBe('BT1-P1-');
    });

    it('should encode a level of F as all points unlocked', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      const sut = BuildCode.fromAllocation(
        mockTalentTree,
        FULL_UNLOCK_LEVEL,
        TalentAllocation.create({ p_might: 10 }),
      );

      expect(sut.level).toBe(FULL_UNLOCK_LEVEL);
      expect(sut.value).toBe('BT1-PF-000A');
    });

    it('should refuse a node the tree does not hold rather than dropping it from the payload', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      expect(() =>
        BuildCode.fromAllocation(mockTalentTree, 40, TalentAllocation.create({ k_fury: 3 })),
      ).toThrow(BadRequestException);
    });

    it('should refuse a rank above the node’s max rather than clamping it', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      expect(() =>
        BuildCode.fromAllocation(mockTalentTree, 40, TalentAllocation.create({ p_might: 11 })),
      ).toThrow(BadRequestException);
    });

    it('should refuse a rank that does not fit in one hex digit rather than truncating it', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();
      const wideNode = TalentNode.create({
        gameKey: 'p_wide',
        name: 'Wide',
        kind: TalentNodeKind.SMALL,
        cost: 1,
        maxRank: 20,
        requires: [],
      });
      const { mockTalentTree: wideTree } = mockTalentTreeVoFactory({
        nodes: [...mockTalentTree.nodes, wideNode],
      });

      expect(() =>
        BuildCode.fromAllocation(wideTree, 400, TalentAllocation.create({ p_wide: 16 })),
      ).toThrow('does not fit in one hex digit');
    });
  });

  describe('parse', () => {
    it('should read the vocation, level and payload without needing a tree', () => {
      const sut = BuildCode.parse(KNOWN_GOOD_CODE);

      expect(sut.vocation).toBe(Vocation.DRUID);
      expect(sut.level).toBe(147);
      expect(sut.payload).toBe('0300103000100100004022004800003000003');
    });

    it('should read a level of F as all points unlocked', () => {
      expect(BuildCode.parse('BT1-PF-000A').level).toBe(FULL_UNLOCK_LEVEL);
    });

    it.each([
      ['the wrong prefix', 'BT2-D147-0300'],
      ['an unknown vocation letter', 'BT1-X147-0300'],
      ['a non-numeric level', 'BT1-Dxx-0300'],
      ['a non-hex payload', 'BT1-D147-03Z0'],
      ['no separator', 'BT1D1470300'],
    ])('should reject a code with %s, naming the expected format', (_case, code) => {
      expect(() => BuildCode.parse(code)).toThrow(BadRequestException);
      expect(() => BuildCode.parse(code)).toThrow('BT1-<KPSDM>');
    });
  });

  describe('toAllocation', () => {
    it('should round-trip an allocation through its own code', () => {
      const { sut, mockRanks, mockTalentTree } = makeSut();

      expect(BuildCode.parse(sut.value).toAllocation(mockTalentTree).ranks).toEqual(mockRanks);
    });

    it('should reject a code whose vocation is not the tree’s', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      expect(() => BuildCode.parse('BT1-D147-0300').toAllocation(mockTalentTree)).toThrow(
        BadRequestException,
      );
    });

    it('should reject a payload longer than the tree has nodes', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      expect(() => BuildCode.parse('BT1-P40-100300').toAllocation(mockTalentTree)).toThrow(
        BadRequestException,
      );
    });

    it('should reject a digit above the node’s max rather than clamping it', () => {
      const { mockTalentTree } = mockTalentTreeVoFactory();

      // Position 3 is p_might, whose max is 10 — a digit of B is 11.
      expect(() => BuildCode.parse('BT1-P40-000B').toAllocation(mockTalentTree)).toThrow(
        BadRequestException,
      );
    });
  });
});
