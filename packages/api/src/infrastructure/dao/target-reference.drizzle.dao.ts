import { Inject, Injectable } from '@nestjs/common';
import { asc, desc, eq, inArray } from 'drizzle-orm';

import type {
  HuntReadModel,
  MonsterAbilityReadModel,
  MonsterReadModel,
  SnapshotMultipliersReadModel,
  TargetListItemReadModel,
  TargetReferenceDao,
} from '../../application/dao/target-reference.dao';
import { gameSnapshot } from '../../config/database/schemas/game-snapshot.schema';
import { hunt, huntMonster } from '../../config/database/schemas/hunt.schema';
import { monster, monsterResist } from '../../config/database/schemas/monster.schema';
import { DATABASE, resolveHandle, type AppDatabase } from '../../config/modules/database.module';
import type { Element } from '../../domain/value-object/element.enum';

type MonsterRowType = {
  monsterId: number;
  gameKey: string;
  name: string;
  hp: number;
  exp: number;
  dmgMin: number | null;
  dmgMax: number | null;
  abilities: unknown;
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * `monster.abilities` is the source blob held verbatim. Only entries carrying the four fields the
 * damage mix is computed from survive; anything else is data the extractor has not shaped yet, and
 * dropping it is safer than guessing a default that would move a number.
 */
function toAbilities(abilities: unknown): MonsterAbilityReadModel[] {
  if (!Array.isArray(abilities)) return [];

  return abilities.flatMap((entry) => {
    const ability = asRecord(entry);
    const element = ability?.['element'];
    const min = asNumber(ability?.['min']);
    const max = asNumber(ability?.['max']);
    const chance = asNumber(ability?.['chance']);
    const intervalMs = asNumber(ability?.['interval']);

    if (
      typeof element !== 'string' ||
      min === undefined ||
      max === undefined ||
      chance === undefined ||
      intervalMs === undefined
    ) {
      return [];
    }

    return [{ element, min, max, chance, intervalMs }];
  });
}

/**
 * Everything a target context is derived from, read-only. Contexts are computed rather than stored,
 * so there is no repository counterpart and no aggregate to load (non-negotiable 7).
 */
@Injectable()
export class DrizzleTargetReferenceDao implements TargetReferenceDao {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** The request's transaction when one is open, so a read sees writes made earlier in it. */
  private get handle() {
    return resolveHandle(this.db);
  }

  private async findMonsterRows(monsterIds: number[]): Promise<MonsterReadModel[]> {
    if (monsterIds.length === 0) return [];

    const rows: MonsterRowType[] = await this.handle
      .select({
        monsterId: monster.id,
        gameKey: monster.gameKey,
        name: monster.name,
        hp: monster.hp,
        exp: monster.exp,
        dmgMin: monster.dmgMin,
        dmgMax: monster.dmgMax,
        abilities: monster.abilities,
      })
      .from(monster)
      .where(inArray(monster.id, monsterIds));

    const resistRows = await this.handle
      .select({
        monsterId: monsterResist.monsterId,
        element: monsterResist.element,
        value: monsterResist.value,
      })
      .from(monsterResist)
      .where(inArray(monsterResist.monsterId, monsterIds));

    return rows.map((row) => ({
      monsterId: row.monsterId,
      gameKey: row.gameKey,
      name: row.name,
      hp: row.hp,
      exp: row.exp,
      dmgMin: row.dmgMin,
      dmgMax: row.dmgMax,
      abilities: toAbilities(row.abilities),
      resists: resistRows
        .filter((resist) => resist.monsterId === row.monsterId)
        .map((resist) => ({ element: resist.element as Element, value: resist.value })),
    }));
  }

  async findMonster(monsterId: number): Promise<MonsterReadModel | undefined> {
    const [found] = await this.findMonsterRows([monsterId]);

    return found;
  }

  async findHunt(huntId: number): Promise<HuntReadModel | undefined> {
    const [row] = await this.handle
      .select({
        huntId: hunt.id,
        gameKey: hunt.gameKey,
        name: hunt.name,
        minLevel: hunt.minLevel,
        maxAlive: hunt.maxAlive,
        spawnMs: hunt.spawnMs,
        bossMonsterId: hunt.bossMonsterId,
        bossGameKey: monster.gameKey,
        bossName: monster.name,
      })
      .from(hunt)
      .leftJoin(monster, eq(hunt.bossMonsterId, monster.id))
      .where(eq(hunt.id, huntId));

    if (row === undefined) return undefined;

    const poolRows = await this.handle
      .select({
        monsterId: huntMonster.monsterId,
        position: huntMonster.position,
        weight: huntMonster.weight,
      })
      .from(huntMonster)
      .where(eq(huntMonster.huntId, huntId))
      .orderBy(asc(huntMonster.position));

    const monsters = await this.findMonsterRows(poolRows.map((pool) => pool.monsterId));

    return {
      ...row,
      // Source order, preserved: the pool is what a hunt *is*, and a reordered pool would change
      // nothing numerically but would make two runs of the same hunt read as different targets.
      monsters: poolRows.flatMap((pool) => {
        const found = monsters.find((entry) => entry.monsterId === pool.monsterId);

        return found === undefined
          ? []
          : [{ position: pool.position, weight: pool.weight, monster: found }];
      }),
    };
  }

  async findLatestMultipliers(): Promise<SnapshotMultipliersReadModel | undefined> {
    const [row] = await this.handle
      .select({ snapshotId: gameSnapshot.id, monsterMult: gameSnapshot.monsterMult })
      .from(gameSnapshot)
      .orderBy(desc(gameSnapshot.id))
      .limit(1);

    return row;
  }

  async listTargets(): Promise<TargetListItemReadModel[]> {
    return this.handle
      .select({
        huntId: hunt.id,
        huntKey: hunt.gameKey,
        huntName: hunt.name,
        minLevel: hunt.minLevel,
        stageBossMonsterId: hunt.bossMonsterId,
        stageBossName: monster.name,
      })
      .from(hunt)
      .leftJoin(monster, eq(hunt.bossMonsterId, monster.id))
      .orderBy(asc(hunt.minLevel), asc(hunt.name));
  }
}
