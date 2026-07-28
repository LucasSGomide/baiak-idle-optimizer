import { eq, sql } from 'drizzle-orm';

import { firstRow, IntegrationTestHarness } from '../../integration-test.harness';
import { talentNode, talentNodeEffect } from '../../schemas/talent-node.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import type { SourceTalentTree } from '../reference-source.type';
import { loadReferenceSources } from '../reference-source.util';
import type { SeederContext } from '../static-data.seeder';
import { seedTalentNodes } from './talent-nodes.seeder';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (sha256: string): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources, snapshotId: seedSnapshotId };
  };

  const sourceNodeCount = ['K', 'P', 'S', 'D', 'M']
    .map((letter) => sources.talentTrees[letter] as SourceTalentTree)
    .reduce((count, tree) => count + Object.keys(tree.nodes).length, 0);

  return { sut: seedTalentNodes, harness, db: harness.db, sources, contextFor, sourceNodeCount };
}

describe('seedTalentNodes', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert every node of all five trees under its mapped vocation, stable across re-runs', async () => {
    const { sut, db, sources, contextFor, sourceNodeCount } = await makeSut();
    const first = await contextFor('a'.repeat(64));
    await sut(first);

    const second = await contextFor('c'.repeat(64));
    await sut(second);

    const perVocation = await db
      .select({ vocation: talentNode.vocation, count: sql<number>`count(*)::int` })
      .from(talentNode)
      .groupBy(talentNode.vocation);
    const total = perVocation.reduce((count, row) => count + row.count, 0);
    const knightTree = sources.talentTrees['K'] as SourceTalentTree;

    expect(total).toBe(sourceNodeCount);
    expect(perVocation.find((row) => row.vocation === 'knight')?.count).toBe(
      Object.keys(knightTree.nodes).length,
    );
    expect(perVocation.map((row) => row.vocation).sort()).toEqual([
      'druid',
      'knight',
      'monk',
      'paladin',
      'sorcerer',
    ]);
  });

  it('should read k_fury back with its source shape and one per-rank atkPct effect', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const node = firstRow(
      await db.select().from(talentNode).where(eq(talentNode.gameKey, 'k_fury')),
    );
    const effects = await db
      .select()
      .from(talentNodeEffect)
      .where(eq(talentNodeEffect.nodeId, node.id));

    expect(node).toMatchObject({
      vocation: 'knight',
      tier: 0,
      col: 1,
      kind: 'small',
      cost: 1,
      maxRank: 10,
      requires: [],
    });
    expect(effects).toEqual([
      expect.objectContaining({ effectKey: 'atkPct', value: 1.5, isPerRank: true }),
    ]);
  });

  it('should read a node with req back as sibling game keys in requires', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const node = firstRow(
      await db.select().from(talentNode).where(eq(talentNode.gameKey, 'k_haste')),
    );

    expect(node.requires).toEqual(['k_fury']);
  });

  it('should store notable effects with is_per_rank false', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const node = firstRow(
      await db.select().from(talentNode).where(eq(talentNode.gameKey, 'k_combat_mastery')),
    );
    const effects = await db
      .select()
      .from(talentNodeEffect)
      .where(eq(talentNodeEffect.nodeId, node.id));

    expect(node.kind).toBe('notable');
    expect(effects.length).toBeGreaterThan(0);
    expect(effects.every((effect) => !effect.isPerRank)).toBe(true);
  });

  it('should store absorb_all as one effect row, not seven per-element rows', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const node = firstRow(
      await db.select().from(talentNode).where(eq(talentNode.gameKey, 'k_resilience')),
    );
    const effects = await db
      .select()
      .from(talentNodeEffect)
      .where(eq(talentNodeEffect.nodeId, node.id));

    expect(effects.filter((effect) => effect.effectKey === 'absorb_all')).toHaveLength(1);
    expect(effects.some((effect) => effect.effectKey.startsWith('absorb_f'))).toBe(false);
  });
});
