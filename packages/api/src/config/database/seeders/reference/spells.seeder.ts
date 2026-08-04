import { sql } from 'drizzle-orm';

import { spell } from '../../schemas/spell.schema';
import { chunked, type SeederContext } from '../static-data.seeder';
import { toSpellValues } from './spell.mapper';

/**
 * The 107 spells and runes. FKs against nothing but `game_snapshot`, so it can run anywhere in the
 * list.
 *
 * Upserts on `words`, the natural key `cast_event.words` joins on: `first_seen_snapshot_id` is
 * written once on insert and never touched again, so a spell a game deploy removes stays visible as
 * a row whose `last_seen_snapshot_id` stopped advancing.
 */
export async function seedSpells({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const spells = sources.spells.spells.map(toSpellValues);

  for (const batch of chunked(spells)) {
    await db
      .insert(spell)
      .values(
        batch.map((values) => ({
          ...values,
          firstSeenSnapshotId: snapshotId,
          lastSeenSnapshotId: snapshotId,
        })),
      )
      .onConflictDoUpdate({
        target: spell.words,
        set: {
          name: sql`excluded.name`,
          vocs: sql`excluded.vocs`,
          element: sql`excluded.element`,
          level: sql`excluded.level`,
          manaCost: sql`excluded.mana_cost`,
          cooldownMs: sql`excluded.cooldown_ms`,
          groupCooldownMs: sql`excluded.group_cooldown_ms`,
          groupName: sql`excluded.group_name`,
          goldCost: sql`excluded.gold_cost`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }
}
