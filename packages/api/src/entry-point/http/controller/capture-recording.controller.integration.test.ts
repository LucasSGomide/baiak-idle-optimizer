import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';

import { BAIAK_GAME_PORT, type BaiakGamePort } from '../../../application/port/baiak-game.port';
import { mockParsedCharacterFactory } from '../../../application/port/baiak-game.port.mock';
import {
  mockCombatlogFrame,
  mockJoinedFrame,
  mockLogWaveFrame,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from '../../../application/write/capture-frame.mock';
import { firstRow, IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { capture, wave } from '../../../config/database/schemas/capture.schema';
import { characterSnapshot } from '../../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../../config/database/schemas/game-snapshot.schema.integration.mock';
import { seedHuntFactory } from '../../../config/database/schemas/hunt.schema.integration.mock';
import { talentNode } from '../../../config/database/schemas/talent-node.schema';
import { CaptureModule } from '../../../config/modules/capture.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import type { RecordingClosedResponseDto } from '../dto/recording-closed-response.dto';
import type { RecordingStatusResponseDto } from '../dto/recording-status-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';
import { TransactionInterceptor } from '../interceptor/transaction.interceptor';

/** A structurally real, tiny capture: a joined frame, one announced wave, one combat entry. */
function mockFrames(at = MOCK_CAPTURE_START_MS, spanMs = 1_000): Record<string, unknown>[] {
  return [
    mockJoinedFrame({ at }),
    mockLogWaveFrame({ w: 1, at }),
    mockCombatlogFrame([MOCK_COMBATLOG_ENTRIES.dealt], at + spanMs),
  ].map((line) => JSON.parse(line) as Record<string, unknown>);
}

/**
 * Records a run whose frames really sit between its two boundary snapshots.
 *
 * The fixed `MOCK_CAPTURE_START_MS` is a date in the past, and a boundary snapshot is taken from
 * the real clock — a window whose frames predate both snapshots brackets neither. So the frames are
 * stamped after the start route has returned, and the stop is held back far enough that the closing
 * snapshot's `captured_at` genuinely follows the last frame.
 */
async function recordLive(app: NestFastifyApplication, beforeStop?: () => void) {
  await app.inject({ method: 'POST', url: '/captures/recording', payload: {} });
  await app.inject({
    method: 'POST',
    url: '/captures/recording/frames',
    // A ten-millisecond hunt: short enough that the sleep below reliably outlasts it.
    payload: { frames: mockFrames(Date.now(), 10) },
  });

  beforeStop?.();
  await new Promise((resolve) => setTimeout(resolve, 50));

  return await app.inject({ method: 'DELETE', url: '/captures/recording' });
}

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'capture-recording-'));
  const mockTempRoot = join(workspace, 'temp');
  const { mockParsedCharacter } = mockParsedCharacterFactory({ treeRanks: {}, equipment: [] });
  const mockBaiakGamePort: BaiakGamePort = {
    listCharacters: jest.fn().mockResolvedValue([mockParsedCharacter]),
  };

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
  })
    // The one collaborator that would reach the live game. Both recording boundaries snapshot the
    // party, so every start and stop in this suite goes through it. The build carries no talents
    // and no equipment on purpose: it keeps the fixture off the reference catalog, which this
    // suite does not seed.
    .overrideProvider(BAIAK_GAME_PORT)
    .useValue(mockBaiakGamePort)
    .compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness, db: harness.db, mockTempRoot, mockBaiakGamePort, mockParsedCharacter };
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

/** The one talent the build-change fixture allocates. Any seeded node would do. */
const MOCK_TALENT_NODE_KEY = 'p_might';

/** A `talent_node` for the respec fixture to point at — an unseeded key is a 404 on save. */
async function seedTalentNode(db: Awaited<ReturnType<typeof makeSut>>['db'], snapshotId: number) {
  await db.insert(talentNode).values({
    gameKey: MOCK_TALENT_NODE_KEY,
    vocation: 'paladin',
    name: 'Might',
    tier: 1,
    col: 1,
    kind: 'stat',
    cost: 1,
    maxRank: 10,
    firstSeenSnapshotId: snapshotId,
    lastSeenSnapshotId: snapshotId,
  });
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
      const { app, db } = await makeSut();
      // A start snapshots the party first, and a snapshot needs the reference bundle it is judged
      // against — so every start in this suite needs the world seeded, not only the loads.
      await seedWorld(db);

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
      const { app, db } = await makeSut();
      await seedWorld(db);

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
      const { app, db, mockTempRoot } = await makeSut();
      await seedWorld(db);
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
      const { app, db, mockTempRoot } = await makeSut();
      await seedWorld(db);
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

  describe('snapshot linking', () => {
    /**
     * The dedupe is not defeated to force a second row: an unchanged build is one
     * `character_snapshot` referenced from both ends, which is what makes a pair of runs
     * comparable without inventing history that did not happen.
     */
    it('should link both ends to the same deduplicated snapshot when the build did not change', async () => {
      const { app, db } = await makeSut();
      await seedWorld(db);

      await recordLive(app);

      const snapshots = await db.select().from(characterSnapshot);
      expect(snapshots).toHaveLength(1);
      const row = firstRow(await db.select().from(capture));
      expect(row.startSnapshotId).toBe(firstRow(snapshots).id);
      expect(row.endSnapshotId).toBe(firstRow(snapshots).id);

      await app.close();
    });

    it('should link two rows and flag the capture when the build changed mid-recording', async () => {
      const { app, db, mockBaiakGamePort, mockParsedCharacter } = await makeSut();
      const seedSnapshotId = await seedWorld(db);
      await seedTalentNode(db, seedSnapshotId);

      // A respec between the two boundaries — the exact case roadmap 32's A/B runs create, and the
      // reason the run has to be flagged rather than averaged into a comparison.
      await recordLive(app, () => {
        jest
          .mocked(mockBaiakGamePort.listCharacters)
          .mockResolvedValue([
            { ...mockParsedCharacter, treeRanks: { [MOCK_TALENT_NODE_KEY]: 1 } },
          ]);
      });

      const snapshots = await db.select().from(characterSnapshot);
      expect(snapshots).toHaveLength(2);
      const row = firstRow(await db.select().from(capture));
      expect(row.startSnapshotId).not.toBeNull();
      expect(row.startSnapshotId).not.toBe(row.endSnapshotId);
      expect(row.isHeterogeneous).toBe(true);
      expect(row.heterogeneityReason).toBe('build_change');

      await app.close();
    });

    /** What makes the closing snapshot resolve as the end side rather than as a second start. */
    it('should take the closing snapshot after the last frame the capture holds', async () => {
      const { app, db } = await makeSut();
      await seedWorld(db);

      await recordLive(app);

      const row = firstRow(await db.select().from(capture));
      // The build held still, so the one stored snapshot *is* the end side.
      const endSnapshot = firstRow(await db.select().from(characterSnapshot));
      expect(row.endSnapshotId).toBe(endSnapshot.id);
      // Roadmap 54: what makes it the end side is that it was *last seen* after the last frame.
      // `captured_at` is frozen at first sight and now sits before the window, so asserting on it
      // here would be asserting the bug this item removed.
      expect(row.endedAt?.getTime()).toBeLessThan(endSnapshot.lastSeenAt.getTime());
      expect(endSnapshot.capturedAt.getTime()).toBeLessThanOrEqual(row.startedAt.getTime());

      await app.close();
    });
  });

  describe('naming a run at record time', () => {
    /** The moment the operator knows what the run is for is the moment they start it. */
    it('should store the name the start request carried', async () => {
      const { app, db } = await makeSut();
      await seedWorld(db);

      await app.inject({
        method: 'POST',
        url: '/captures/recording',
        payload: { name: '  respec A — full magic  ' },
      });
      await app.inject({
        method: 'POST',
        url: '/captures/recording/frames',
        payload: { frames: mockFrames() },
      });
      await app.inject({ method: 'DELETE', url: '/captures/recording' });

      expect(firstRow(await db.select().from(capture)).name).toBe('respec A — full magic');

      await app.close();
    });

    it('should store null, not an empty string, when no name was given', async () => {
      const { app, db } = await makeSut();
      await seedWorld(db);

      await record(app);

      expect(firstRow(await db.select().from(capture)).name).toBeNull();

      await app.close();
    });

    /** A name is a label, never an identity — nothing groups, dedupes or joins on it. */
    it('should let a second run carry the same name', async () => {
      const { app, db } = await makeSut();
      await seedWorld(db);

      for (const at of [MOCK_CAPTURE_START_MS, MOCK_CAPTURE_START_MS + 60_000]) {
        await app.inject({
          method: 'POST',
          url: '/captures/recording',
          payload: { name: 'respec A' },
        });
        await app.inject({
          method: 'POST',
          url: '/captures/recording/frames',
          payload: { frames: mockFrames(at) },
        });
        await app.inject({ method: 'DELETE', url: '/captures/recording' });
      }

      const rows = await db.select().from(capture);
      expect(rows.map((row) => row.name)).toEqual(['respec A', 'respec A']);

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
