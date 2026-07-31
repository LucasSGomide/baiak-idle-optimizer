import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import type { TalentNodeKind } from '../../domain/value-object/talent-node-kind.enum';
import { TalentNode } from '../../domain/value-object/talent-node.vo';
import { TalentTree } from '../../domain/value-object/talent-tree.vo';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleTalentTreeDao } from './talent-tree.drizzle.dao';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleTalentTreeDao(harness.db), harness, db: harness.db };
}

describe('DrizzleTalentTreeDao', () => {
  // Read-only over the real reference catalog — seeded once, never mutated, so no per-test cleanup.
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 120_000);

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('listNodes', () => {
    it('should return every vocation’s nodes with cost, max rank, kind and requires', async () => {
      const { sut } = await makeSut();

      const nodes = await sut.listNodes();

      expect(new Set(nodes.map((node) => node.vocation))).toEqual(new Set(Object.values(Vocation)));
      expect(nodes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            gameKey: 'k_fury',
            vocation: Vocation.KNIGHT,
            name: 'Fury',
            kind: 'small',
            cost: 1,
            maxRank: 10,
            requires: [],
          }),
          expect.objectContaining({ gameKey: 'k_haste', requires: ['k_fury'] }),
          expect.objectContaining({ gameKey: 'k_combat_mastery', kind: 'notable' }),
        ]),
      );
    });

    it('should return only the requested vocation, ordered by game key', async () => {
      const { sut } = await makeSut();

      const nodes = await sut.listNodes(Vocation.DRUID);

      expect(nodes.length).toBeGreaterThan(0);
      expect(nodes.every((node) => node.vocation === Vocation.DRUID)).toBe(true);
      expect(nodes.map((node) => node.gameKey)).toEqual(
        [...nodes.map((node) => node.gameKey)].sort(),
      );
    });

    it('should return rows a talent tree builds from, priced at the simulator’s full-tree cost', async () => {
      const { sut } = await makeSut();

      const nodes = await sut.listNodes(Vocation.KNIGHT);

      const tree = TalentTree.create({
        vocation: Vocation.KNIGHT,
        nodes: nodes.map((node) =>
          TalentNode.create({ ...node, kind: node.kind as TalentNodeKind }),
        ),
      });

      expect(tree.fullCost).toBe(4745);
    });
  });
});
