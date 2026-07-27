import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { tmpdir } from 'node:os';

import { IntegrationTestHarness } from '../../../config/database/integration-test.harness';
import { seedGameSnapshotFactory } from '../../../config/database/schemas/game-snapshot.schema.integration.mock';
import { CaptureModule } from '../../../config/modules/capture.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import { HeterogeneityReason } from '../../../domain/value-object/heterogeneity-reason.enum';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from '../../../infrastructure/dao/capture.drizzle.dao.integration.mock';
import type { CaptureResponseDto } from '../dto/capture-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';

const CAPTURE_START = new Date('2026-01-02T00:00:00.000Z');
const BEFORE_START = new Date('2026-01-01T00:00:00.000Z');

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
            BAIAK_TOKEN: 'super-secret-baiak-token-sentinel',
            // CaptureModule also wires the loader's storage; the read path never touches it, but
            // the provider is still constructed when the module compiles.
            CAPTURE_STORAGE_ROOT: tmpdir(),
          }),
        ],
      }),
      DatabaseModule,
      CaptureModule,
    ],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness, db: harness.db };
}

describe('CaptureController', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('GET /captures', () => {
    it('should return one row per capture, newest first, with hunt, window and level range', async () => {
      const { app, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId);
      const { seedCharacterId: paladinId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        snapshots: [{ level: 120, capturedAt: BEFORE_START }],
      });
      const { seedCharacterId: druidId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Fineco',
        vocation: 'druid',
        snapshots: [{ level: 118, capturedAt: BEFORE_START }],
      });
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'a'.repeat(64),
        huntId: seedHuntId,
        startedAt: BEFORE_START,
        endedAt: new Date('2026-01-01T02:03:00.000Z'),
        memberCharacterIds: [paladinId, druidId],
      });
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'b'.repeat(64),
        huntId: seedHuntId,
        startedAt: CAPTURE_START,
        endedAt: new Date('2026-01-02T01:00:00.000Z'),
        memberCharacterIds: [paladinId, druidId],
      });

      const response = await app.inject({ method: 'GET', url: '/captures' });

      expect(response.statusCode).toBe(200);
      const body = response.json<CaptureResponseDto[]>();
      expect(body).toHaveLength(2);
      expect(body[0]).toEqual(
        expect.objectContaining({
          huntName: 'Troll Cave',
          startedAt: CAPTURE_START.toISOString(),
          endedAt: '2026-01-02T01:00:00.000Z',
          isHeterogeneous: false,
          reason: null,
          heterogeneousAt: null,
          partyLevelRange: { min: 118, max: 120 },
        }),
      );
      expect(body[1]?.startedAt).toBe(BEFORE_START.toISOString());

      await app.close();
    });

    it('should serialise a capture with no hunt, no end and no snapshotted party as nulls', async () => {
      const { app, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'c'.repeat(64),
        startedAt: CAPTURE_START,
      });

      const response = await app.inject({ method: 'GET', url: '/captures' });

      expect(response.statusCode).toBe(200);
      const body = response.json<CaptureResponseDto[]>();
      expect(body).toHaveLength(1);
      expect(body[0]?.huntName).toBeNull();
      expect(body[0]?.endedAt).toBeNull();
      expect(body[0]?.partyLevelRange).toBeNull();

      await app.close();
    });

    it('should expose the heterogeneity reason and the instant the state changed', async () => {
      const { app, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'd'.repeat(64),
        startedAt: CAPTURE_START,
        isHeterogeneous: true,
        reason: HeterogeneityReason.LEVELUP,
        heterogeneousAt: new Date('2026-01-02T01:22:00.000Z'),
      });

      const response = await app.inject({ method: 'GET', url: '/captures' });

      const body = response.json<CaptureResponseDto[]>();
      expect(body[0]?.isHeterogeneous).toBe(true);
      expect(body[0]?.reason).toBe('levelup');
      expect(body[0]?.heterogeneousAt).toBe('2026-01-02T01:22:00.000Z');

      await app.close();
    });

    it('should return an empty array when no capture has been loaded', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/captures' });

      expect(response.statusCode).toBe(200);
      expect(response.json<CaptureResponseDto[]>()).toEqual([]);

      await app.close();
    });
  });
});
