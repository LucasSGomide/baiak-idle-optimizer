import { sql } from 'drizzle-orm';

import { boss, bossSummon } from '../../schemas/boss.schema';
import { monster } from '../../schemas/monster.schema';
import type { SeederContext, SeederDatabase } from '../static-data.seeder';
import { toBossValues } from './boss.mapper';

/**
 * The 96 standalone bosses and the 4 summon refs the 3 summoning ones declare. Runs after
 * `seedMonsters` — both `boss.monster_id` and `boss_summon.monster_id` FK against real monster rows.
 *
 * An unresolvable monster game key is a hard failure of the run, not a skipped row: it means the
 * monster catalog and the boss list disagree, and a boss with no monster behind it has no HP,
 * resists or loot to show.
 */
export async function seedBosses({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const bosses = sources.bosses.bosses.map(toBossValues);
  const idByGameKey = await monsterIdByGameKey(db);

  const resolveMonsterId = (bossKey: string, monsterKey: string): number => {
    const id = idByGameKey.get(monsterKey);

    if (id === undefined) {
      throw new Error(
        `Boss "${bossKey}" references monster "${monsterKey}", which the catalog does not have`,
      );
    }

    return id;
  };

  // Every key is resolved before the first write, so a boss list that disagrees with the monster
  // catalog aborts the run without leaving the 90-odd rows that preceded it behind.
  const rows = bosses.map((values) => ({
    gameKey: values.gameKey,
    monsterId: resolveMonsterId(values.gameKey, values.gameKey),
    minLevel: values.minLevel,
    rarity: values.rarity,
    summonCount: values.summonCount,
    summons: values.summons.map((entry) => ({
      monsterId: resolveMonsterId(values.gameKey, entry.monsterKey),
      position: entry.position,
    })),
  }));

  for (const { summons: _summons, ...values } of rows) {
    await db
      .insert(boss)
      .values({
        ...values,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .onConflictDoUpdate({
        target: boss.gameKey,
        set: {
          monsterId: sql`excluded.monster_id`,
          minLevel: sql`excluded.min_level`,
          rarity: sql`excluded.rarity`,
          summonCount: sql`excluded.summon_count`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }

  const bossIdByGameKey = new Map(
    (await db.select({ id: boss.id, gameKey: boss.gameKey }).from(boss)).map((row) => [
      row.gameKey,
      row.id,
    ]),
  );

  const summonRows = rows.flatMap((values) => {
    const bossId = bossIdByGameKey.get(values.gameKey);

    if (bossId === undefined) {
      throw new Error(`Boss "${values.gameKey}" was not inserted`);
    }

    return values.summons.map((entry) => ({ bossId, ...entry }));
  });

  // Replaced wholesale each run — a boss whose summon list shrank must not keep stale rows.
  await db.delete(bossSummon);

  if (summonRows.length > 0) {
    await db.insert(bossSummon).values(summonRows);
  }
}

async function monsterIdByGameKey(db: SeederDatabase): Promise<Map<string, number>> {
  const rows = await db.select({ id: monster.id, gameKey: monster.gameKey }).from(monster);

  return new Map(rows.map((row) => [row.gameKey, row.id]));
}
