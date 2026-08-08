import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import { character, characterSnapshot } from '../../../config/database/schemas/character.schema';
import { IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { CharacterModule } from '../../../config/modules/character.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import type { CharacterSnapshot } from '../../../domain/aggregate/character-snapshot.aggregate';
import {
  mockCharacterSnapshotAggregateFactory,
  mockFlattenedCharacterSnapshotFactory,
} from '../../../domain/aggregate/character-snapshot.aggregate.mock';
import { CHARACTER_SNAPSHOT_REPOSITORY } from '../../../domain/repository/character-snapshot.repository';
import { StatSource } from '../../../domain/value-object/stat-source.enum';
import { mockCharactersListResponseFactory } from '../../../infrastructure/adapter/baiak-game.http.adapter.mock';
import { DrizzleCharacterSnapshotRepository } from '../../../infrastructure/repository/character-snapshot.drizzle.repository';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';
import { TransactionInterceptor } from '../interceptor/transaction.interceptor';
import type { CharacterResponseDto } from '../dto/character-response.dto';
import type { SnapshotCharactersResponseDto } from '../dto/snapshot-characters-response.dto';

const MOCK_TOKEN = 'super-secret-baiak-token-sentinel';

type MakeSutPropsType = {
  token?: string;
  /** Makes the run blow up once this many snapshots have been written, mid-transaction. */
  failAfterSaves?: number;
};

async function makeSut(props?: MakeSutPropsType) {
  const harness = await IntegrationTestSetup.getInstance();

  const builder = Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            DATABASE_URL: harness.connectionUri,
            BAIAK_API_URL: 'https://any-host.example/api/trpc',
            BAIAK_TOKEN: props?.token ?? MOCK_TOKEN,
          }),
        ],
      }),
      DatabaseModule,
      CharacterModule,
    ],
    // Production wires this in `app.module.ts`; without it the request has no transaction to roll
    // back.
    providers: [{ provide: APP_INTERCEPTOR, useClass: TransactionInterceptor }],
  });

  const repository = new DrizzleCharacterSnapshotRepository(harness.db);

  const { failAfterSaves } = props ?? {};

  if (failAfterSaves !== undefined) {
    // Delegates to the real repository — so rows genuinely land inside the request's transaction —
    // and then throws, which is the only way to prove the rollback covers what was already written.
    let saved = 0;
    builder.overrideProvider(CHARACTER_SNAPSHOT_REPOSITORY).useValue({
      save: async (snapshot: CharacterSnapshot) => {
        const result = await repository.save(snapshot);
        saved += 1;
        if (saved >= failAfterSaves) throw new Error('Snapshot run failed part-way');

        return result;
      },
    });
  }

  const module = await builder.compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness, db: harness.db, repository };
}

/** Answers the adapter's `characters.list` call with a recorded envelope, or the given failure. */
function mockGameApi(props?: { status?: number }) {
  const { mockCharactersListResponse } = mockCharactersListResponseFactory();
  const status = props?.status ?? 200;

  const body = JSON.stringify(status === 200 ? mockCharactersListResponse : {});

  // A fresh Response per call — a single instance would have its body consumed by the first
  // request, and the second would fail with "Body is unusable" instead of hitting the dedupe path.
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() =>
      Promise.resolve(
        new Response(body, { status, headers: { 'content-type': 'application/json' } }),
      ),
    );
}

describe('CharacterController', () => {
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 120_000);

  afterEach(async () => {
    // The game API is spied on per test; leaving it mocked would leak into the next one.
    jest.restoreAllMocks();
    const { db } = await makeSut();
    await db.delete(character);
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
      // The vector rides on the aggregate now, so `save` is the only call that writes it.
      const { mockCharacterSnapshot } = mockFlattenedCharacterSnapshotFactory();
      await repository.save(mockCharacterSnapshot);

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

    it('should expose a frozen capturedAt and a moving lastSeenAt after a dedupe', async () => {
      const { app, repository } = await makeSut();
      const { mockCharacterSnapshot: first } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: again } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-05T00:00:00.000Z'),
        volatile: { exp: 3_000_000, gold: 9, stamina: 90 },
      });
      await repository.save(first);
      await repository.save(again);

      const response = await app.inject({ method: 'GET', url: '/characters' });

      const body = response.json<CharacterResponseDto[]>();
      // Roadmap 54: the screen needs both — one answers "which build", the other "how current".
      expect(body[0]?.snapshot?.capturedAt).toBe('2026-01-01T00:00:00.000Z');
      expect(body[0]?.snapshot?.lastSeenAt).toBe('2026-01-05T00:00:00.000Z');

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

  describe('POST /characters/snapshot', () => {
    it('should return the seen, inserted and deduplicated counts the use case produced', async () => {
      mockGameApi();
      const { app, db } = await makeSut();

      const response = await app.inject({ method: 'POST', url: '/characters/snapshot' });

      expect(response.statusCode).toBe(200);
      // Two characters in the recorded envelope, neither snapshotted before.
      expect(response.json<SnapshotCharactersResponseDto>()).toEqual({
        seen: 2,
        inserted: 2,
        deduplicated: 0,
      });
      expect(await db.select().from(characterSnapshot)).toHaveLength(2);

      await app.close();
    });

    it('should count an unchanged build as deduplicated on a second run', async () => {
      mockGameApi();
      const { app } = await makeSut();

      await app.inject({ method: 'POST', url: '/characters/snapshot' });
      const response = await app.inject({ method: 'POST', url: '/characters/snapshot' });

      expect(response.json<SnapshotCharactersResponseDto>()).toEqual({
        seen: 2,
        inserted: 0,
        deduplicated: 2,
      });

      await app.close();
    });

    it('should return 401 when BAIAK_TOKEN is unset', async () => {
      mockGameApi();
      const { app } = await makeSut({ token: '' });

      const response = await app.inject({ method: 'POST', url: '/characters/snapshot' });

      expect(response.statusCode).toBe(401);
      expect(response.json<{ message: string }>().message).toBe('BAIAK_TOKEN is not configured');

      await app.close();
    });

    it('should return 401 when the game API rejects the token', async () => {
      mockGameApi({ status: 401 });
      const { app } = await makeSut();

      const response = await app.inject({ method: 'POST', url: '/characters/snapshot' });

      expect(response.statusCode).toBe(401);
      expect(response.json<{ message: string }>().message).toBe('Baiak token expired');
      expect(response.body).not.toContain(MOCK_TOKEN);

      await app.close();
    });

    it('should return 502 for any other game API failure, distinct from the token cases', async () => {
      mockGameApi({ status: 500 });
      const { app } = await makeSut();

      const response = await app.inject({ method: 'POST', url: '/characters/snapshot' });

      expect(response.statusCode).toBe(502);
      expect(response.json<{ message: string }>().message).toContain('HTTP 500');

      await app.close();
    });

    it('should leave no partial rows when the run fails part-way through', async () => {
      mockGameApi();
      // The first character is written, the second blows up — the request's single transaction is
      // what has to take the first one back out.
      const { app, db } = await makeSut({ failAfterSaves: 1 });

      const response = await app.inject({ method: 'POST', url: '/characters/snapshot' });

      expect(response.statusCode).toBe(500);
      expect(await db.select().from(character)).toHaveLength(0);
      expect(await db.select().from(characterSnapshot)).toHaveLength(0);

      await app.close();
    });
  });
});
