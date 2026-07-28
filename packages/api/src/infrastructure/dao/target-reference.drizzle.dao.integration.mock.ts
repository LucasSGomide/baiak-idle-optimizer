import { ELEMENT_VALUES } from '../../config/database/schemas/enums.schema';
import { gameSnapshot } from '../../config/database/schemas/game-snapshot.schema';
import { hunt, huntMonster } from '../../config/database/schemas/hunt.schema';
import { monster, monsterResist } from '../../config/database/schemas/monster.schema';
import {
  firstRow,
  type IntegrationTestDatabase,
} from '../../config/database/integration-test.setup';

/** `adminConfig.monsterMult` as `data/server-config.json` states it. */
export const SEED_MONSTER_MULT = {
  config: {
    boss: { hp: 150, atk: 200, def: 300, exp: 100 },
    monster: { hp: 200, atk: 200, def: 150, exp: 100 },
    stageBoss: { hp: 300, atk: 200, def: 300, exp: 200 },
  },
  defaults: {
    monster: { hp: 100, exp: 100, atk: 100, def: 100 },
    boss: { hp: 100, exp: 100, atk: 100, def: 100 },
    stageBoss: { hp: 100, exp: 100, atk: 100, def: 100 },
  },
};

export async function seedSnapshotWithMultipliersFactory(
  db: IntegrationTestDatabase,
  options?: { sha256?: string; monsterMult?: unknown },
) {
  const row = firstRow(
    await db
      .insert(gameSnapshot)
      .values({
        bundleUrl: 'https://baiakidle.com/jogar/assets/index-Bso2MvjM.js',
        sha256: options?.sha256 ?? 'c'.repeat(64),
        fetchedAt: new Date('2026-01-01T00:00:00.000Z'),
        monsterMult: options?.monsterMult ?? SEED_MONSTER_MULT,
        activeEvents: {},
      })
      .returning({ id: gameSnapshot.id }),
  );

  return { seedSnapshotId: row.id };
}

export type SeedMonsterOptionsType = {
  gameKey: string;
  name: string;
  hp: number;
  exp: number;
  dmgMin?: number;
  dmgMax?: number;
  abilities?: unknown;
  /** Overrides per element; anything unnamed is seeded as 0, as the merge writes it. */
  resists?: Partial<Record<(typeof ELEMENT_VALUES)[number], number>>;
};

/** A monster plus all seven `monster_resist` rows — the set the schema treats as closed. */
export async function seedMonsterWithResistsFactory(
  db: IntegrationTestDatabase,
  snapshotId: number,
  options: SeedMonsterOptionsType,
) {
  const row = firstRow(
    await db
      .insert(monster)
      .values({
        gameKey: options.gameKey,
        name: options.name,
        hp: options.hp,
        exp: options.exp,
        dmgMin: options.dmgMin ?? null,
        dmgMax: options.dmgMax ?? null,
        abilities: options.abilities ?? null,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .returning({ id: monster.id }),
  );

  await db.insert(monsterResist).values(
    ELEMENT_VALUES.map((element) => ({
      monsterId: row.id,
      element,
      value: options.resists?.[element] ?? 0,
    })),
  );

  return { seedMonsterId: row.id };
}

export type SeedHuntOptionsType = {
  gameKey: string;
  name: string;
  minLevel?: number;
  maxAlive?: number;
  spawnMs?: number;
  bossMonsterId?: number;
  /** In source order — `position` is assigned from the array index. */
  pool: Array<{ monsterId: number; weight?: number }>;
};

export async function seedHuntWithPoolFactory(
  db: IntegrationTestDatabase,
  snapshotId: number,
  options: SeedHuntOptionsType,
) {
  const row = firstRow(
    await db
      .insert(hunt)
      .values({
        gameKey: options.gameKey,
        name: options.name,
        minLevel: options.minLevel ?? 1,
        maxAlive: options.maxAlive ?? null,
        spawnMs: options.spawnMs ?? null,
        bossMonsterId: options.bossMonsterId ?? null,
        firstSeenSnapshotId: snapshotId,
        lastSeenSnapshotId: snapshotId,
      })
      .returning({ id: hunt.id }),
  );

  if (options.pool.length > 0) {
    await db.insert(huntMonster).values(
      options.pool.map((entry, position) => ({
        huntId: row.id,
        monsterId: entry.monsterId,
        position,
        weight: entry.weight ?? null,
      })),
    );
  }

  return { seedHuntId: row.id };
}
