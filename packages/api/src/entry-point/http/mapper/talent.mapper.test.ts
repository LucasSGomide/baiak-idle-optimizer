import { BadRequestException } from '@nestjs/common';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { TalentEvaluationType } from '../../../application/read/evaluate-talent-allocation.use-case';
import type { TalentTreeCatalogType } from '../../../application/read/get-talent-tree.use-case';
import { StatSource } from '../../../domain/value-object/stat-source.enum';
import { TalentNodeKind } from '../../../domain/value-object/talent-node-kind.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';
import { TalentNodeResponseDto, TalentTreeResponseDto } from '../dto/talent-tree-response.dto';
import { TalentEvaluationResponseDto } from '../dto/talent-evaluation-response.dto';
import { toTalentEvaluationResponse, toTalentRanks, toTalentTreeResponse } from './talent.mapper';

function makeSut() {
  const mockCatalog: TalentTreeCatalogType = {
    vocation: Vocation.PALADIN,
    fullCost: 185,
    nodes: [
      {
        gameKey: 'p_zealot',
        name: 'Zealot',
        tier: 2,
        col: 1,
        kind: 'notable',
        cost: 40,
        maxRank: 1,
        requires: ['p_divine_grace', 'p_crusader'],
        effects: [{ effectKey: 'critChance', value: 5, isPerRank: false }],
      },
    ],
  };

  const mockEvaluation: TalentEvaluationType = {
    vocation: Vocation.PALADIN,
    level: 100,
    budget: 100,
    spent: 55,
    unspent: 45,
    stats: [{ statKey: 'atkPct', value: 4.5, source: StatSource.TALENT }],
    buildCode: 'BT1-P100-02031',
  };

  return { mockCatalog, mockEvaluation };
}

describe('talent.mapper', () => {
  describe('toTalentTreeResponse', () => {
    it('should build the tree DTO with its nodes and their effects', () => {
      const { mockCatalog } = makeSut();

      const dto = toTalentTreeResponse(mockCatalog);

      expect(dto).toBeInstanceOf(TalentTreeResponseDto);
      expect(dto.vocation).toBe(Vocation.PALADIN);
      expect(dto.fullCost).toBe(185);
      expect(dto.nodes[0]).toBeInstanceOf(TalentNodeResponseDto);
      expect(dto.nodes[0]).toMatchObject({
        gameKey: 'p_zealot',
        kind: TalentNodeKind.NOTABLE,
        requires: ['p_divine_grace', 'p_crusader'],
        effects: [{ effectKey: 'critChance', value: 5, isPerRank: false }],
      });
    });

    it('should copy the requires list rather than aliasing the use case’s array', () => {
      const { mockCatalog } = makeSut();

      const dto = toTalentTreeResponse(mockCatalog);
      dto.nodes[0]!.requires.push('p_intruder');

      expect(mockCatalog.nodes[0]!.requires).toEqual(['p_divine_grace', 'p_crusader']);
    });
  });

  describe('toTalentEvaluationResponse', () => {
    it('should build the evaluation DTO with its stat vector and build code', () => {
      const { mockEvaluation } = makeSut();

      const dto = toTalentEvaluationResponse(mockEvaluation);

      expect(dto).toBeInstanceOf(TalentEvaluationResponseDto);
      expect(dto).toMatchObject({
        vocation: Vocation.PALADIN,
        level: 100,
        budget: 100,
        spent: 55,
        unspent: 45,
        buildCode: 'BT1-P100-02031',
      });
      expect(dto.stats).toEqual([{ statKey: 'atkPct', value: 4.5, source: StatSource.TALENT }]);
    });
  });

  describe('toTalentRanks', () => {
    it('should turn the request list into the domain’s rank map', () => {
      expect(
        toTalentRanks([
          { nodeGameKey: 'p_might', rank: 3 },
          { nodeGameKey: 'p_zealot', rank: 1 },
        ]),
      ).toEqual({ p_might: 3, p_zealot: 1 });
    });

    it('should reject a node listed twice rather than letting the last one win', () => {
      expect(() =>
        toTalentRanks([
          { nodeGameKey: 'p_might', rank: 3 },
          { nodeGameKey: 'p_might', rank: 4 },
        ]),
      ).toThrow(BadRequestException);
    });
  });

  /**
   * Doc 17 flagged the DTO-factory pattern as drift and doc 06 did not add a third way; this slice
   * shapes its responses in the mapper, so its DTOs must carry no static factory at all.
   */
  describe('the response shaping rule', () => {
    it('should leave every talent DTO free of a static factory', () => {
      const dtoRoot = join(__dirname, '..', 'dto');
      const talentDtos = readdirSync(dtoRoot).filter((name) => name.startsWith('talent'));

      expect(talentDtos.length).toBeGreaterThan(0);
      expect(
        talentDtos.filter((name) =>
          /static\s+from\b/.test(readFileSync(join(dtoRoot, name), 'utf8')),
        ),
      ).toEqual([]);
    });
  });
});
