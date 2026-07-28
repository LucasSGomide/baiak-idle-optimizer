import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import { IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { DatabaseModule } from '../../../config/modules/database.module';
import { TargetContextModule } from '../../../config/modules/target-context.module';
import { Element } from '../../../domain/value-object/element.enum';
import {
  seedHuntWithPoolFactory,
  seedMonsterWithResistsFactory,
  seedSnapshotWithMultipliersFactory,
} from '../../../infrastructure/dao/target-reference.drizzle.dao.integration.mock';
import type {
  TargetCatalogResponseDto,
  TargetContextResponseDto,
} from '../dto/target-context-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            BAIAK_API_URL: 'https://any-host.example/api/trpc',
            BAIAK_TOKEN: 'super-secret-baiak-token-sentinel',
          }),
        ],
      }),
      DatabaseModule,
      TargetContextModule,
    ],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness, db: harness.db };
}

/** Troll Cave as the game declares it, plus Elf Lair for the stage-boss case. */
async function seedTargets(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedSnapshotWithMultipliersFactory(db);
  const { seedMonsterId: trollId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
    gameKey: 'troll',
    name: 'Troll',
    hp: 50,
    exp: 20,
    dmgMin: 0,
    dmgMax: 15,
    resists: { energy: 20, earth: -10, holy: 10, death: -10 },
  });
  const { seedMonsterId: swampId } = await seedMonsterWithResistsFactory(db, seedSnapshotId, {
    gameKey: 'swamp_troll',
    name: 'Swamp Troll',
    hp: 150,
    exp: 40,
    dmgMin: 0,
    dmgMax: 15,
  });
  const { seedHuntId } = await seedHuntWithPoolFactory(db, seedSnapshotId, {
    gameKey: 'troll-cave',
    name: 'Troll Cave',
    minLevel: 1,
    maxAlive: 4,
    spawnMs: 2200,
    pool: [{ monsterId: trollId }, { monsterId: swampId }],
  });
  await seedHuntWithPoolFactory(db, seedSnapshotId, {
    gameKey: 'elf-lair',
    name: 'Elf',
    minLevel: 8,
    bossMonsterId: swampId,
    pool: [{ monsterId: trollId }],
  });

  return { seedHuntId, trollId, swampId, seedSnapshotId };
}

describe('TargetContextController', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('GET /target-contexts/hunts/:huntId', () => {
    it('should return the hunt’s context with every field populated', async () => {
      const { app, db } = await makeSut();
      const { seedHuntId, seedSnapshotId } = await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: `/target-contexts/hunts/${seedHuntId}?vocation=knight&level=100`,
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<TargetContextResponseDto>();

      expect(body.kind).toBe('hunt');
      expect(body.targetKey).toBe('troll-cave');
      expect(body.targetName).toBe('Troll Cave');
      // Troll 50 and Swamp Troll 150 at the server's `monster` 200%, uniformly averaged.
      expect(body.effectiveHp).toBe(200);
      expect(body.resistances).toHaveLength(7);
      expect(body.resistances.find((entry) => entry.element === Element.ENERGY)?.value).toBe(10);
      expect(body.incomingDamageMix).toHaveLength(7);
      expect(body.expectedFightDurationMs).toBe(4 * 2200);
      expect(body.monsterCount).toBe(4);
      expect(body.spawnCadenceMs).toBe(2200);
      expect(body.maxKillsPerHour).toBeCloseTo(3_600_000 / 2200, 5);
      expect(body.stageBossKey).toBeNull();
      expect(body.constraints).toEqual({ vocation: 'knight', level: 100, ownedItemKeys: [] });
      expect(body.isUncertain).toBe(false);
      expect(body.unverifiedFields).toEqual([]);
      expect(body.snapshotId).toBe(seedSnapshotId);
      expect(body.hash).toMatch(/^[0-9a-f]{64}$/);

      await app.close();
    });

    it('should return 404 for a hunt id nothing carries', async () => {
      const { app, db } = await makeSut();
      await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: '/target-contexts/hunts/404?vocation=knight',
      });

      expect(response.statusCode).toBe(404);

      await app.close();
    });

    it('should return 400 for a vocation the game does not declare', async () => {
      const { app, db } = await makeSut();
      const { seedHuntId } = await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: `/target-contexts/hunts/${seedHuntId}?vocation=necromancer`,
      });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('GET /target-contexts/monsters/:monsterId', () => {
    it('should return the variant-scaled context for one creature', async () => {
      const { app, db } = await makeSut();
      const { trollId } = await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: `/target-contexts/monsters/${trollId}?variant=monster&vocation=knight&level=100`,
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<TargetContextResponseDto>();

      expect(body.kind).toBe('hunt');
      expect(body.targetKey).toBe('troll');
      expect(body.effectiveHp).toBe(100);
      expect(body.monsterCount).toBe(1);
      expect(body.spawnCadenceMs).toBeNull();
      expect(body.maxKillsPerHour).toBeNull();
      expect(body.expectedFightDurationMs).toBeNull();

      await app.close();
    });

    it('should report the uncertainty of an unverified stage boss in the response', async () => {
      const { app, db } = await makeSut();
      const { trollId } = await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: `/target-contexts/monsters/${trollId}?variant=stage_boss&vocation=knight&level=100`,
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<TargetContextResponseDto>();

      expect(body.kind).toBe('stage_boss');
      // 50 HP at the server's `stageBoss` 300%.
      expect(body.effectiveHp).toBe(150);
      expect(body.isUncertain).toBe(true);
      expect(body.unverifiedFields).toEqual(
        expect.arrayContaining(['effectiveHp', 'incomingDamageMix']),
      );

      await app.close();
    });

    it('should return 404 for a monster id nothing carries', async () => {
      const { app, db } = await makeSut();
      await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: '/target-contexts/monsters/404?variant=monster&vocation=knight',
      });

      expect(response.statusCode).toBe(404);

      await app.close();
    });

    it('should return 400 for a variant the server declares no multipliers for', async () => {
      const { app, db } = await makeSut();
      const { trollId } = await seedTargets(db);

      const response = await app.inject({
        method: 'GET',
        url: `/target-contexts/monsters/${trollId}?variant=world_boss&vocation=knight`,
      });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('GET /target-contexts/targets', () => {
    it('should return the hunts, their stage bosses, and the enum vocabularies', async () => {
      const { app, db } = await makeSut();
      await seedTargets(db);

      const response = await app.inject({ method: 'GET', url: '/target-contexts/targets' });

      expect(response.statusCode).toBe(200);
      const body = response.json<TargetCatalogResponseDto>();

      expect(body.targets).toEqual([
        expect.objectContaining({
          huntKey: 'troll-cave',
          huntName: 'Troll Cave',
          minLevel: 1,
          stageBossMonsterId: null,
          stageBossName: null,
        }),
        expect.objectContaining({
          huntKey: 'elf-lair',
          minLevel: 8,
          stageBossName: 'Swamp Troll',
        }),
      ]);
      expect(body.variants).toEqual(['monster', 'boss', 'stage_boss']);
      expect(body.objectives).toEqual(['dps', 'sustain', 'ehp', 'xp_per_hour', 'gold_per_hour']);

      await app.close();
    });
  });
});
