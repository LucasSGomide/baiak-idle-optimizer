import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import { character } from '../../../config/database/schemas/character.schema';
import { imbuement } from '../../../config/database/schemas/imbuement.schema';
import { IntegrationTestHarness } from '../../../config/database/integration-test.harness';
import { CharacterModule } from '../../../config/modules/character.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import { mockCharacterSnapshotAggregateFactory } from '../../../domain/aggregate/character-snapshot.aggregate.mock';
import { StatSource } from '../../../domain/value-object/stat-source.enum';
import { DrizzleCharacterSnapshotRepository } from '../../../infrastructure/repository/character-snapshot.drizzle.repository';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';
import type { CharacterResponseDto } from '../dto/character-response.dto';

const MOCK_TOKEN = 'super-secret-baiak-token-sentinel';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            BAIAK_API_URL: 'https://any-host.example/api/trpc',
            BAIAK_TOKEN: MOCK_TOKEN,
          }),
        ],
      }),
      DatabaseModule,
      CharacterModule,
    ],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const repository = new DrizzleCharacterSnapshotRepository(harness.db);

  return { app, harness, db: harness.db, repository };
}

describe('CharacterController', () => {
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 120_000);

  afterEach(async () => {
    const { db } = await makeSut();
    await db.delete(character);
    await db.delete(imbuement);
  });

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('GET /characters', () => {
    it('should return each character with its latest snapshot level, talent ranks and equipment', async () => {
      const { app, repository } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      await repository.save(mockCharacterSnapshot);

      const response = await app.inject({ method: 'GET', url: '/characters' });

      expect(response.statusCode).toBe(200);
      const body = response.json<CharacterResponseDto[]>();
      expect(body).toHaveLength(1);
      expect(body[0]).toEqual(
        expect.objectContaining({ gameId: 'any-game-id', name: 'any-name', vocation: 'paladin' }),
      );
      expect(body[0]?.snapshot?.level).toBe(120);
      expect(body[0]?.snapshot?.talents).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ nodeGameKey: 'p_might', nodeName: 'Might', rank: 10 }),
        ]),
      );
      expect(body[0]?.snapshot?.equipment).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            slot: 'weapon',
            itemGameKey: 'falcon bow',
            tier: 'epic',
            imbuements: expect.arrayContaining([
              expect.objectContaining({
                imbuementGameId: 'vampirism',
                tier: 'intricate',
                msRemaining: 3_600_000,
              }),
            ]),
          }),
        ]),
      );

      await app.close();
    });

    it('should include the stat vector with a source on every entry', async () => {
      const { app, repository } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      const { snapshotId } = await repository.save(mockCharacterSnapshot);
      await repository.replaceStats(snapshotId, [
        { statKey: 'atkPct', value: 15, source: StatSource.TALENT },
        { statKey: 'critChance', value: 1.05, source: StatSource.RARITY_ATTR },
      ]);

      const response = await app.inject({ method: 'GET', url: '/characters' });

      const body = response.json<CharacterResponseDto[]>();
      const stats = body[0]?.snapshot?.stats ?? [];
      expect(stats).toHaveLength(2);
      for (const stat of stats) {
        expect(Object.values(StatSource)).toContain(stat.source);
      }

      await app.close();
    });

    it('should return only the most recent snapshot for a character with two', async () => {
      const { app, repository } = await makeSut();
      const { mockCharacterSnapshot: first } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: respecced } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-02T00:00:00.000Z'),
        level: 121,
        talents: [{ nodeGameKey: 'p_might', rank: 10 }],
      });
      await repository.save(first);
      await repository.save(respecced);

      const response = await app.inject({ method: 'GET', url: '/characters' });

      const body = response.json<CharacterResponseDto[]>();
      expect(body).toHaveLength(1);
      expect(body[0]?.snapshot?.level).toBe(121);
      expect(body[0]?.snapshot?.talents).toHaveLength(1);

      await app.close();
    });

    it('should list a character with no snapshots with a null snapshot', async () => {
      const { app, db } = await makeSut();
      await db
        .insert(character)
        .values({ gameId: 'other-game-id', name: 'other-name', vocation: 'druid' });

      const response = await app.inject({ method: 'GET', url: '/characters' });

      expect(response.statusCode).toBe(200);
      const body = response.json<CharacterResponseDto[]>();
      expect(body).toHaveLength(1);
      expect(body[0]?.snapshot).toBeNull();

      await app.close();
    });

    it('should never expose the configured token', async () => {
      const { app, repository } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      await repository.save(mockCharacterSnapshot);

      const response = await app.inject({ method: 'GET', url: '/characters' });

      expect(response.statusCode).toBe(200);
      expect(response.body).not.toContain(MOCK_TOKEN);

      await app.close();
    });
  });
});
