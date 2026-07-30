import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import {
  mockCombatlogFrame,
  mockJoinedFrame,
  mockLogWaveFrame,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from '../../../application/write/capture-frame.mock';
import { IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { capture, wave } from '../../../config/database/schemas/capture.schema';
import { seedGameSnapshotFactory } from '../../../config/database/schemas/game-snapshot.schema.integration.mock';
import { seedHuntFactory } from '../../../config/database/schemas/hunt.schema.integration.mock';
import { CaptureModule } from '../../../config/modules/capture.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import type { RecordingClosedResponseDto } from '../dto/recording-closed-response.dto';
import type { RecordingStatusResponseDto } from '../dto/recording-status-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';
import { TransactionInterceptor } from '../interceptor/transaction.interceptor';

/** A structurally real, tiny capture: a joined frame, one announced wave, one combat entry. */
function mockFrames(): Record<string, unknown>[] {
  return [
    mockJoinedFrame(),
    mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
    mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], MOCK_CAPTURE_START_MS + 1_000),
  ].map((line) => JSON.parse(line) as Record<string, unknown>);
}

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'capture-recording-'));
  const mockTempRoot = join(workspace, 'temp');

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
            CAPTURE_STORAGE_ROOT: join(workspace, 'stored'),
            CAPTURE_TEMP_ROOT: mockTempRoot,
          }),
        ],
      }),
      DatabaseModule,
      CaptureModule,
    ],
    // The real global interceptor, so the suite proves the frame route is genuinely kept off it
    // rather than only that the decorator is present.
    providers: [{ provide: APP_INTERCEPTOR, useClass: TransactionInterceptor }],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness, db: harness.db, mockTempRoot };
}

/**
 * The reference rows a load needs: a `game_snapshot` for provenance, and the `hunt` the posted
 * frames name — a capture that resolves no hunt is refused rather than stored (roadmap 21).
 */
async function seedWorld(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  await seedHuntFactory(db, seedSnapshotId);

  return seedSnapshotId;
}

/** Records a whole capture the way the widget does: start, post frames, stop. */
async function record(app: NestFastifyApplication, frames = mockFrames()) {
  await app.inject({ method: 'POST', url: '/captures/recording', payload: {} });
  await app.inject({ method: 'POST', url: '/captures/recording/frames', payload: { frames } });

  return await app.inject({ method: 'DELETE', url: '/captures/recording' });
}

describe('CaptureRecordingController', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('POST /captures/recording', () => {
    it('should mint a window and report it counting down from the default ten minutes', async () => {
      const { app } = await makeSut();

      const started = await app.inject({
        method: 'POST',
        url: '/captures/recording',
        payload: {},
      });

      expect(started.statusCode).toBe(201);
      const body = started.json<RecordingStatusResponseDto>();
      expect(body.uuid).toMatch(/^[0-9a-f-]{36}$/);
      expect(body.recording).toBe(true);

      const status = await app.inject({ method: 'GET', url: '/captures/recording' });
      const reported = status.json<RecordingStatusResponseDto>();
      expect(reported.recording).toBe(true);
      expect(reported.uuid).toBe(body.uuid);
      expect(reported.secondsLeft).toBeGreaterThan(590);
      expect(reported.secondsLeft).toBeLessThanOrEqual(600);

      // Closing the app disarms the deadline, so the window needs no explicit stop here.
      await app.close();
    });

    it('should honour a duration given in the start body', async () => {
      const { app } = await makeSut();

      const started = await app.inject({
        method: 'POST',
        url: '/captures/recording',
        payload: { durationSeconds: 30 },
      });

      expect(started.json<RecordingStatusResponseDto>().secondsLeft).toBeLessThanOrEqual(30);

      // Closing the app disarms the deadline, so the window needs no explicit stop here.
      await app.close();
    });

    it('should refuse a second window and leave the open one untouched', async () => {
      const { app, mockTempRoot } = await makeSut();
      const first = await app.inject({ method: 'POST', url: '/captures/recording', payload: {} });
      const uuid = first.json<RecordingStatusResponseDto>().uuid;
      await app.inject({
        method: 'POST',
        url: '/captures/recording/frames',
        payload: { frames: mockFrames() },
      });

      const second = await app.inject({ method: 'POST', url: '/captures/recording', payload: {} });

      expect(second.statusCode).toBe(409);
      // The open window's frames are somebody's hunt — nothing about it moved.
      expect(await readdir(mockTempRoot)).toEqual([`${uuid ?? ''}.ndjson`]);
      const status = await app.inject({ method: 'GET', url: '/captures/recording' });
      expect(status.json<RecordingStatusResponseDto>().uuid).toBe(uuid);

      // Closing the app disarms the deadline, so the window needs no explicit stop here.
      await app.close();
    });
  });

  describe('GET /captures/recording', () => {
    it('should report nothing recording, with no uuid, when no window is open', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/captures/recording' });

      expect(response.statusCode).toBe(200);
      expect(response.json<RecordingStatusResponseDto>()).toEqual({
        recording: false,
        uuid: null,
        startedAt: null,
        expiresAt: null,
        secondsLeft: null,
      });

      await app.close();
    });
  });

  describe('POST /captures/recording/frames', () => {
    it('should write nothing and answer 409 when no window is open', async () => {
      const { app, mockTempRoot } = await makeSut();

      const response = await app.inject({
        method: 'POST',
        url: '/captures/recording/frames',
        payload: { frames: mockFrames() },
      });

      expect(response.statusCode).toBe(409);
      await expect(readdir(mockTempRoot).catch(() => [])).resolves.toEqual([]);

      await app.close();
    });

    it('should append batches to the one open window', async () => {
      const { app, mockTempRoot } = await makeSut();
      await app.inject({ method: 'POST', url: '/captures/recording', payload: {} });

      const first = await app.inject({
        method: 'POST',
        url: '/captures/recording/frames',
        payload: { frames: mockFrames() },
      });
      await app.inject({
        method: 'POST',
        url: '/captures/recording/frames',
        payload: { frames: mockFrames() },
      });

      expect(first.statusCode).toBe(204);
      expect(await readdir(mockTempRoot)).toHaveLength(1);

      // Closing the app disarms the deadline, so the window needs no explicit stop here.
      await app.close();
    });
  });

  describe('DELETE /captures/recording', () => {
    it('should write a capture from the posted bytes and leave no temp file', async () => {
      const { app, db, mockTempRoot } = await makeSut();
      await seedWorld(db);

      const stopped = await record(app);

      expect(stopped.statusCode).toBe(200);
      const body = stopped.json<RecordingClosedResponseDto>();
      expect(body.captureId).not.toBeNull();
      expect(body.alreadyLoaded).toBe(false);
      expect(body.waveCount).toBe(1);

      const rows = await db.select().from(capture);
      expect(rows).toHaveLength(1);
      // The natural key is the sha256 of exactly the bytes that were posted.
      expect(rows[0]?.fileSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(rows[0]?.filePath).toContain(`${rows[0]?.fileSha256 ?? ''}.ndjson`);
      expect(await db.select().from(wave)).toHaveLength(1);
      expect(await readdir(mockTempRoot)).toEqual([]);

      const status = await app.inject({ method: 'GET', url: '/captures/recording' });
      expect(status.json<RecordingStatusResponseDto>().recording).toBe(false);

      await app.close();
    });

    it('should report the second recording of identical bytes as already loaded', async () => {
      const { app, db } = await makeSut();
      await seedWorld(db);

      await record(app);
      const stopped = await record(app);

      const body = stopped.json<RecordingClosedResponseDto>();
      expect(body.alreadyLoaded).toBe(true);
      expect(body.captureId).toBeNull();
      expect(await db.select().from(capture)).toHaveLength(1);

      await app.close();
    });

    it('should answer 409 when nothing is recording', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'DELETE', url: '/captures/recording' });

      expect(response.statusCode).toBe(409);

      await app.close();
    });
  });

  describe('the deadline', () => {
    it('should finalise a window that expires, with no stop call', async () => {
      const { app, db, mockTempRoot } = await makeSut();
      await seedWorld(db);

      await app.inject({
        method: 'POST',
        url: '/captures/recording',
        // The shortest window the DTO allows, so the timer really fires rather than being faked.
        payload: { durationSeconds: 10 },
      });
      await app.inject({
        method: 'POST',
        url: '/captures/recording/frames',
        payload: { frames: mockFrames() },
      });

      // Waiting on the row, not on the status: the window stops being open the instant the timer
      // claims it, which is before the load it then runs has finished.
      await waitUntil(async () => (await db.select().from(capture)).length === 1);

      // The tab could have closed the moment recording started; the capture still landed.
      const status = await app.inject({ method: 'GET', url: '/captures/recording' });
      expect(status.json<RecordingStatusResponseDto>().recording).toBe(false);
      expect(await readdir(mockTempRoot)).toEqual([]);

      await app.close();
    }, 45_000);
  });
});

/** Polls until `condition` holds, so the deadline test waits on the outcome, not on a fixed sleep. */
async function waitUntil(condition: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 25_000;

  while (Date.now() < deadline) {
    if (await condition()) return;

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error('Timed out waiting for the recording window to close');
}
