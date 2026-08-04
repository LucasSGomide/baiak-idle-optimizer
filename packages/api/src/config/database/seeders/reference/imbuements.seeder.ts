import { sql } from 'drizzle-orm';

import { imbuement } from '../../schemas/imbuement.schema';
import { chunked, type SeederContext } from '../static-data.seeder';
import { toImbuementValues } from './imbuement.mapper';

/**
 * The 22 imbuements at three tiers each. FKs against nothing but `game_snapshot` — running next to
 * `seedItems` is convention (they share the `category` / `imb_cats` join), not a constraint.
 *
 * Upserts on `game_key`: `first_seen_snapshot_id` is written once on insert and never touched
 * again, so an imbuement a game deploy removes stays visible as a row whose `last_seen_snapshot_id`
 * stopped advancing.
 */
export async function seedImbuements({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const imbuements = toImbuementValues(sources.imbuements);

  for (const batch of chunked(imbuements)) {
    await db
      .insert(imbuement)
      .values(
        batch.map((values) => ({
          ...values,
          firstSeenSnapshotId: snapshotId,
          lastSeenSnapshotId: snapshotId,
        })),
      )
      .onConflictDoUpdate({
        target: imbuement.gameKey,
        set: {
          gameId: sql`excluded.game_id`,
          name: sql`excluded.name`,
          category: sql`excluded.category`,
          tier: sql`excluded.tier`,
          effectKey: sql`excluded.effect_key`,
          value: sql`excluded.value`,
          goldCost: sql`excluded.gold_cost`,
          durationMs: sql`excluded.duration_ms`,
          bonusEffectKey: sql`excluded.bonus_effect_key`,
          bonusValue: sql`excluded.bonus_value`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }
}
