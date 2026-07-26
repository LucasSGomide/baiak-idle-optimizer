import { sql } from 'drizzle-orm';

import { monster, monsterLoot, monsterResist } from '../../schemas/monster.schema';
import { resistConflict } from '../../schemas/resist-conflict.schema';
import { chunked, type SeederContext, type SeederDatabase } from '../static-data.seeder';
import { toMonsterValues, toResistConflictValues } from './monster.mapper';

/**
 * The 276 monsters, their seven resistances each and their loot tables.
 *
 * Monsters are upserted on `game_key` so their surrogate ids stay stable — `hunt_monster` FKs
 * against them. Their children are **replaced** by the run instead of upserted: a monster whose loot
 * list shrank between bundles would otherwise keep the rows it no longer drops.
 *
 * `data/monsters.json` is already the merged `BASE` + `OVERRIDE` result, so `resist` is written
 * as-is; `resist_conflict` records what that merge dropped.
 */
export async function seedMonsters({ db, sources, snapshotId }: SeederContext): Promise<void> {
  const monsters = Object.entries(sources.monsters.monsters).map(([gameKey, source]) =>
    toMonsterValues(gameKey, source),
  );

  await upsertMonsters(db, monsters, snapshotId);

  const idByGameKey = await monsterIdByGameKey(db);

  await replaceResists(db, monsters, idByGameKey);
  await replaceLoot(db, monsters, idByGameKey);
  await replaceResistConflicts(db, sources.resistConflicts.conflicts, idByGameKey);
}

type MonsterValuesList = ReturnType<typeof toMonsterValues>[];

async function upsertMonsters(
  db: SeederDatabase,
  monsters: MonsterValuesList,
  snapshotId: number,
): Promise<void> {
  for (const batch of chunked(monsters, 200)) {
    await db
      .insert(monster)
      .values(
        batch.map(({ resists: _resists, loot: _loot, ...values }) => ({
          ...values,
          firstSeenSnapshotId: snapshotId,
          lastSeenSnapshotId: snapshotId,
        })),
      )
      .onConflictDoUpdate({
        target: monster.gameKey,
        set: {
          name: sql`excluded.name`,
          hp: sql`excluded.hp`,
          exp: sql`excluded.exp`,
          armor: sql`excluded.armor`,
          speed: sql`excluded.speed`,
          size: sql`excluded.size`,
          dmgMin: sql`excluded.dmg_min`,
          dmgMax: sql`excluded.dmg_max`,
          ranged: sql`excluded.ranged`,
          missile: sql`excluded.missile`,
          hitEffect: sql`excluded.hit_effect`,
          lookType: sql`excluded.look_type`,
          lookTypeEx: sql`excluded.look_type_ex`,
          color: sql`excluded.color`,
          outfit: sql`excluded.outfit`,
          abilities: sql`excluded.abilities`,
          lastSeenSnapshotId: sql`excluded.last_seen_snapshot_id`,
          updatedAt: sql`now()`,
        },
      });
  }
}

async function monsterIdByGameKey(db: SeederDatabase): Promise<Map<string, number>> {
  const rows = await db.select({ id: monster.id, gameKey: monster.gameKey }).from(monster);

  return new Map(rows.map((row) => [row.gameKey, row.id]));
}

function resolveMonsterId(idByGameKey: Map<string, number>, gameKey: string): number {
  const id = idByGameKey.get(gameKey);

  if (id === undefined) {
    throw new Error(`Monster "${gameKey}" is referenced but was not seeded`);
  }

  return id;
}

async function replaceResists(
  db: SeederDatabase,
  monsters: MonsterValuesList,
  idByGameKey: Map<string, number>,
): Promise<void> {
  const rows = monsters.flatMap((values) =>
    values.resists.map((resist) => ({
      monsterId: resolveMonsterId(idByGameKey, values.gameKey),
      ...resist,
    })),
  );

  await db.delete(monsterResist);

  for (const batch of chunked(rows, 1_000)) {
    await db.insert(monsterResist).values(batch);
  }
}

async function replaceLoot(
  db: SeederDatabase,
  monsters: MonsterValuesList,
  idByGameKey: Map<string, number>,
): Promise<void> {
  const rows = monsters.flatMap((values) =>
    values.loot.map((entry) => ({
      monsterId: resolveMonsterId(idByGameKey, values.gameKey),
      ...entry,
    })),
  );

  await db.delete(monsterLoot);

  for (const batch of chunked(rows, 1_000)) {
    await db.insert(monsterLoot).values(batch);
  }
}

async function replaceResistConflicts(
  db: SeederDatabase,
  conflicts: SeederContext['sources']['resistConflicts']['conflicts'],
  idByGameKey: Map<string, number>,
): Promise<void> {
  const rows = toResistConflictValues(conflicts).map((conflict) => ({
    monsterId: resolveMonsterId(idByGameKey, conflict.monsterKey),
    element: conflict.element,
    baseValue: conflict.baseValue,
  }));

  await db.delete(resistConflict);

  for (const batch of chunked(rows, 1_000)) {
    await db.insert(resistConflict).values(batch);
  }
}
