import { sql } from 'drizzle-orm';

import { hunt, huntMonster } from '../../schemas/hunt.schema';
import { monster } from '../../schemas/monster.schema';
import type { SeederContext, SeederDatabase } from '../static-data.seeder';
import { toHuntValues } from './hunt.mapper';

/**
 * The 60 hunts and their weighted spawn tables. Runs after `seedMonsters` — `hunt_monster` and
 * `boss_monster_id` FK against real monster rows.
 *
 * An unresolvable monster game key is a hard failure of the run, not a skipped row: it means the
 * monster catalog and the hunt table disagree, and a partial hunt would hide that.
 */
export async function seedHunts({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const hunts = sources.hunts.hunts.map(toHuntValues);
  const idByGameKey = await monsterIdByGameKey(db);

  const resolveMonsterId = (huntKey: string, monsterKey: string): number => {
    const id = idByGameKey.get(monsterKey);

    if (id === undefined) {
      throw new Error(
        `Hunt "${huntKey}" references monster "${monsterKey}", which the catalog does not have`,
      );
    }

    return id;
  };

  for (const values of hunts) {
    await db
      .insert(hunt)
      .values({
        gameKey: values.gameKey,
        name: values.name,
        minLevel: values.minLevel,
        maxAlive: values.maxAlive,
        spawnMs: values.spawnMs,
        bossMonsterId:
          values.bossKey === null ? null : resolveMonsterId(values.gameKey, values.bossKey),
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .onConflictDoUpdate({
        target: hunt.gameKey,
        set: {
          name: sql`excluded.name`,
          minLevel: sql`excluded.min_level`,
          maxAlive: sql`excluded.max_alive`,
          spawnMs: sql`excluded.spawn_ms`,
          bossMonsterId: sql`excluded.boss_monster_id`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }

  const huntIdByGameKey = new Map(
    (await db.select({ id: hunt.id, gameKey: hunt.gameKey }).from(hunt)).map((row) => [
      row.gameKey,
      row.id,
    ]),
  );

  const spawnRows = hunts.flatMap((values) => {
    const huntId = huntIdByGameKey.get(values.gameKey);

    if (huntId === undefined) {
      throw new Error(`Hunt "${values.gameKey}" was not inserted`);
    }

    return values.monsters.map((entry) => ({
      huntId,
      monsterId: resolveMonsterId(values.gameKey, entry.monsterKey),
      position: entry.position,
      weight: entry.weight,
    }));
  });

  // Replaced wholesale each run — a hunt whose spawn list shrank must not keep stale rows.
  await db.delete(huntMonster);
  await db.insert(huntMonster).values(spawnRows);
}

async function monsterIdByGameKey(db: SeederDatabase): Promise<Map<string, number>> {
  const rows = await db.select({ id: monster.id, gameKey: monster.gameKey }).from(monster);

  return new Map(rows.map((row) => [row.gameKey, row.id]));
}
