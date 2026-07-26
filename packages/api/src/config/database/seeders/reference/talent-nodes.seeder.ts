import { sql } from 'drizzle-orm';

import { talentNode, talentNodeEffect } from '../../schemas/talent-node.schema';
import type { SourceTalentTree } from '../reference-source.loader';
import { chunked, type SeederContext, type SeederDatabase } from '../static-data.seeder';
import { toTalentNodeValues, type TalentNodeValues } from './talent-node.mapper';

/**
 * The ~200 talent nodes across the five vocations and their per-rank effects.
 *
 * `nodes.json` keys the trees by vocation letter; anything else at the top level is extractor
 * provenance. The talent cost formula is deliberately **not** materialised here — `cost` and `kind`
 * are stored, the formula belongs to the planner.
 */
export async function seedTalentNodes({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const nodes = Object.entries(sources.talentTrees)
    .filter(([key]) => !key.startsWith('_'))
    .flatMap(([letter, tree]) =>
      Object.entries((tree as SourceTalentTree).nodes).map(([gameKey, source]) =>
        toTalentNodeValues(letter, gameKey, source),
      ),
    );

  await upsertNodes(db, nodes, snapshotId);
  await replaceEffects(db, nodes);
}

async function upsertNodes(
  db: SeederDatabase,
  nodes: TalentNodeValues[],
  snapshotId: number,
): Promise<void> {
  for (const batch of chunked(nodes, 500)) {
    await db
      .insert(talentNode)
      .values(
        batch.map(({ effects: _effects, ...values }) => ({
          ...values,
          firstSeenSnapshotId: snapshotId,
          lastSeenSnapshotId: snapshotId,
        })),
      )
      .onConflictDoUpdate({
        target: talentNode.gameKey,
        set: {
          vocation: sql`excluded.vocation`,
          name: sql`excluded.name`,
          tier: sql`excluded.tier`,
          col: sql`excluded.col`,
          kind: sql`excluded.kind`,
          cost: sql`excluded.cost`,
          maxRank: sql`excluded.max_rank`,
          requires: sql`excluded.requires`,
          description: sql`excluded.description`,
          special: sql`excluded.special`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }
}

async function replaceEffects(db: SeederDatabase, nodes: TalentNodeValues[]): Promise<void> {
  const idRows = await db
    .select({ id: talentNode.id, gameKey: talentNode.gameKey })
    .from(talentNode);
  const idByGameKey = new Map(idRows.map((row) => [row.gameKey, row.id]));

  const rows = nodes.flatMap((values) => {
    const nodeId = idByGameKey.get(values.gameKey);

    if (nodeId === undefined) {
      throw new Error(`Talent node "${values.gameKey}" was not inserted`);
    }

    return values.effects.map((effect) => ({ nodeId, ...effect }));
  });

  // Replaced wholesale — a node whose effect list changed must not keep stale rows.
  await db.delete(talentNodeEffect);

  for (const batch of chunked(rows, 1_000)) {
    await db.insert(talentNodeEffect).values(batch);
  }
}
