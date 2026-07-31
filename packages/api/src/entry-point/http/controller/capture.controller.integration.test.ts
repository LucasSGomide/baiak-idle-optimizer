import { ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { seedGameSnapshotFactory } from '../../../config/database/schemas/game-snapshot.schema.integration.mock';
import { CaptureModule } from '../../../config/modules/capture.module';
import { DatabaseModule } from '../../../config/modules/database.module';
import { HeterogeneityReason } from '../../../domain/value-object/heterogeneity-reason.enum';
import { seedCaptureStatFactory } from '../../../infrastructure/dao/capture-report.drizzle.dao.integration.mock';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from '../../../infrastructure/dao/capture.drizzle.dao.integration.mock';
import type { CaptureDiffResponseDto } from '../dto/capture-diff-response.dto';
import type { CaptureReportResponseDto } from '../dto/capture-report-response.dto';
import type { CaptureResponseDto } from '../dto/capture-response.dto';
import { GlobalExceptionFilter } from '../filters/global-exception.filter';

const CAPTURE_START = new Date('2026-01-02T00:00:00.000Z');
const BEFORE_START = new Date('2026-01-01T00:00:00.000Z');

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
            // CaptureModule also wires the loader's storage; the read path never touches it, but
            // the provider is still constructed when the module compiles.
            CAPTURE_STORAGE_ROOT: tmpdir(),
            CAPTURE_TEMP_ROOT: join(tmpdir(), 'capture-controller-temp'),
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

/** One capture and the world it needs — the naming and deleting suites read nothing else. */
async function seedOneCapture(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  props?: { name?: string; fileSha256?: string; startedAt?: Date; gameSnapshotId?: number },
) {
  const seedSnapshotId =
    props?.gameSnapshotId ?? (await seedGameSnapshotFactory(db)).seedSnapshotId;
  const { seedHuntId } = await seedHuntFactory(
    db,
    seedSnapshotId,
    `Cave ${props?.fileSha256 ?? ''}`,
  );
  const { seedCaptureId } = await seedCaptureFactory(db, {
    gameSnapshotId: seedSnapshotId,
    fileSha256: props?.fileSha256 ?? 'a'.repeat(64),
    name: props?.name,
    huntId: seedHuntId,
    startedAt: props?.startedAt ?? CAPTURE_START,
    endedAt: new Date('2026-01-02T01:00:00.000Z'),
  });

  return { seedCaptureId, seedSnapshotId };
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

  describe('GET /captures/:id/report', () => {
    /** A paladin who deals and a druid who heals — the comparison the roadmap opens with. */
    async function seedReportedCapture(db: Awaited<ReturnType<typeof makeSut>>['db']) {
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, 'Glooth Bandit');
      const { seedCharacterId: paladinId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        snapshots: [],
      });
      const { seedCharacterId: druidId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Fineco',
        vocation: 'druid',
        snapshots: [],
      });
      const { seedCaptureId } = await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'e'.repeat(64),
        huntId: seedHuntId,
        startedAt: CAPTURE_START,
        endedAt: new Date('2026-01-02T02:03:00.000Z'),
        memberCharacterIds: [paladinId, druidId],
      });

      for (const segment of ['boss', 'trash', 'all'] as const) {
        const scale = segment === 'boss' ? 1 : segment === 'trash' ? 3 : 4;

        await seedCaptureStatFactory(db, {
          captureId: seedCaptureId,
          segment,
          characterId: paladinId,
          element: 'holy',
          damage: 300 * scale,
          hits: 100 * scale,
          crits: 3 * scale,
          kills: 10 * scale,
        });
        await seedCaptureStatFactory(db, {
          captureId: seedCaptureId,
          segment,
          characterId: druidId,
          element: 'ice',
          damage: 100 * scale,
          hits: 50 * scale,
        });
        await seedCaptureStatFactory(db, {
          captureId: seedCaptureId,
          segment,
          characterId: druidId,
          healingDone: 200 * scale,
          manaRestored: 400 * scale,
        });
        await seedCaptureStatFactory(db, {
          captureId: seedCaptureId,
          segment,
          durationMs: 900_000 * scale,
          xp: 100_000 * scale,
          gold: 10_000 * scale,
        });
      }

      return { seedCaptureId, paladinId, druidId };
    }

    it('should return boss, trash and all with per-character and per-element numbers', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId, paladinId } = await seedReportedCapture(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/${seedCaptureId}/report`,
      });

      expect(response.statusCode).toBe(200);
      const body = response.json<CaptureReportResponseDto>();
      expect(body.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash', 'all']);

      const boss = body.segments[0];
      expect(boss?.xp).toBe(100_000);
      expect(boss?.gold).toBe(10_000);

      const paladin = boss?.characters.find((each) => each.characterId === paladinId);
      expect(paladin).toEqual(
        expect.objectContaining({ name: 'Finorio', vocation: 'paladin', damage: 300 }),
      );
      expect(paladin?.elements).toEqual([
        expect.objectContaining({ element: 'holy', damage: 300 }),
      ]);

      await app.close();
    });

    it('should derive damage share summing to one and a crit rate of crits over hits', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId, paladinId } = await seedReportedCapture(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/${seedCaptureId}/report`,
      });

      const boss = response.json<CaptureReportResponseDto>().segments[0];
      const shares = boss?.characters.map((each) => each.damageShare ?? 0) ?? [];
      expect(shares.reduce((total, share) => total + share, 0)).toBeCloseTo(1, 10);

      const paladin = boss?.characters.find((each) => each.characterId === paladinId);
      expect(paladin?.critRate).toBeCloseTo(3 / 100, 10);
      // Heal contribution sits beside damage share, so a heal-heavy build is judgeable in one view.
      expect(boss?.characters.find((each) => each.healingDone > 0)?.healShare).toBe(1);

      await app.close();
    });

    it('should return null rather than zero for a ratio with no denominator', async () => {
      const { app, db } = await makeSut();
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        snapshots: [],
      });
      const { seedCaptureId } = await seedCaptureFactory(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'f'.repeat(64),
        startedAt: CAPTURE_START,
      });
      await seedCaptureStatFactory(db, {
        captureId: seedCaptureId,
        segment: 'boss',
        characterId: seedCharacterId,
        element: 'holy',
      });
      await seedCaptureStatFactory(db, { captureId: seedCaptureId, segment: 'boss' });

      const response = await app.inject({
        method: 'GET',
        url: `/captures/${seedCaptureId}/report`,
      });

      const boss = response.json<CaptureReportResponseDto>().segments[0];
      expect(boss?.characters[0]?.critRate).toBeNull();
      expect(boss?.characters[0]?.damageShare).toBeNull();
      expect(boss?.characters[0]?.healShare).toBeNull();
      expect(boss?.xpPerHour).toBeNull();

      await app.close();
    });

    it('should give boss and trash different per-hour rates for the same capture', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId } = await seedReportedCapture(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/${seedCaptureId}/report`,
      });

      const body = response.json<CaptureReportResponseDto>();
      const boss = body.segments[0];
      const trash = body.segments[1];

      expect(boss?.xpPerHour).toBeCloseTo(100_000 / (900_000 / 3_600_000), 5);
      expect(trash?.xpPerHour).toBeCloseTo(300_000 / (2_700_000 / 3_600_000), 5);
      expect(boss?.goldPerHour).toBeCloseTo(10_000 / (900_000 / 3_600_000), 5);

      await app.close();
    });

    it('should flag the crit rate as disputed and leave the measured value alone', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId, paladinId } = await seedReportedCapture(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/${seedCaptureId}/report`,
      });

      const body = response.json<CaptureReportResponseDto>();
      expect(body.critRateIsDisputed).toBe(true);
      const paladin = body.segments[0]?.characters.find((each) => each.characterId === paladinId);
      expect(paladin?.crits).toBe(3);
      expect(paladin?.critRate).toBeCloseTo(3 / 100, 10);

      await app.close();
    });

    it('should return 404 for a capture id that does not exist', async () => {
      const { app } = await makeSut();

      const response = await app.inject({ method: 'GET', url: '/captures/999999/report' });

      expect(response.statusCode).toBe(404);
      expect(response.json<{ message: string }>().message).toContain('999999');

      await app.close();
    });
  });
  describe('GET /captures/diff', () => {
    /** Two captures of the same hunt and party, so only the numbers differ. */
    async function seedTwoCaptures(db: Awaited<ReturnType<typeof makeSut>>['db']) {
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, 'Glooth Bandit');
      const { seedCharacterId: paladinId } = await seedCharacterWithSnapshotsFactory(db, {
        gameSnapshotId: seedSnapshotId,
        name: 'Finorio',
        vocation: 'paladin',
        snapshots: [],
      });

      const captureIds: number[] = [];

      for (const [index, damage] of [300, 600].entries()) {
        const { seedCaptureId } = await seedCaptureFactory(db, {
          gameSnapshotId: seedSnapshotId,
          fileSha256: String(index + 1).repeat(64),
          huntId: seedHuntId,
          startedAt: CAPTURE_START,
          endedAt: new Date('2026-01-02T01:00:00.000Z'),
          memberCharacterIds: [paladinId],
        });

        for (const segment of ['boss', 'trash', 'all'] as const) {
          await seedCaptureStatFactory(db, {
            captureId: seedCaptureId,
            segment,
            characterId: paladinId,
            element: 'holy',
            damage,
            hits: 100,
            crits: 3,
          });
          await seedCaptureStatFactory(db, {
            captureId: seedCaptureId,
            segment,
            durationMs: 3_600_000,
            xp: 100_000,
            gold: 10_000,
          });
        }

        captureIds.push(seedCaptureId);
      }

      return { beforeId: captureIds[0] as number, afterId: captureIds[1] as number, paladinId };
    }

    it('should diff two captures, boss beside trash and never blended', async () => {
      const { app, db } = await makeSut();
      const { beforeId, afterId } = await seedTwoCaptures(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/diff?before=${String(beforeId)}&after=${String(afterId)}`,
      });

      expect(response.statusCode).toBe(200);

      const body = response.json<CaptureDiffResponseDto>();
      expect({ beforeId: body.beforeId, afterId: body.afterId }).toEqual({ beforeId, afterId });
      expect(body.segments.map((segment) => segment.segment)).toEqual(['boss', 'trash']);
      expect(body.critRateIsDisputed).toBe(true);

      await app.close();
    });

    it('should report the damage-per-hour delta for a character on both sides', async () => {
      const { app, db } = await makeSut();
      const { beforeId, afterId, paladinId } = await seedTwoCaptures(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/diff?before=${String(beforeId)}&after=${String(afterId)}`,
      });

      const boss = response.json<CaptureDiffResponseDto>().segments[0];
      const paladin = boss?.characters.find((each) => each.characterId === paladinId);

      // Same one-hour window on both sides, so the per-hour rate is the raw damage.
      expect(paladin?.presence).toBe('both');
      expect(paladin?.damagePerHour.before).toBeCloseTo(300, 6);
      expect(paladin?.damagePerHour.after).toBeCloseTo(600, 6);
      expect(paladin?.damagePerHour.delta).toBeCloseTo(300, 6);

      await app.close();
    });

    it('should return 404 naming whichever id carries no capture', async () => {
      const { app, db } = await makeSut();
      const { beforeId } = await seedTwoCaptures(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/diff?before=${String(beforeId)}&after=999999`,
      });

      expect(response.statusCode).toBe(404);
      expect(response.json<{ message: string }>().message).toContain('999999');

      await app.close();
    });

    it('should reject diffing a capture against itself', async () => {
      const { app, db } = await makeSut();
      const { beforeId } = await seedTwoCaptures(db);

      const response = await app.inject({
        method: 'GET',
        url: `/captures/diff?before=${String(beforeId)}&after=${String(beforeId)}`,
      });

      expect(response.statusCode).toBe(400);

      await app.close();
    });
  });

  describe('PATCH /captures/:id/name', () => {
    /** A run's meaning is often clear only once the numbers are in — hence renaming after the fact. */
    it('should set the name, and the list read model returns it', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId } = await seedOneCapture(db);

      const response = await app.inject({
        method: 'PATCH',
        url: `/captures/${String(seedCaptureId)}/name`,
        payload: { name: 'respec A — full magic' },
      });

      expect(response.statusCode).toBe(204);
      const listed = (await app.inject({ method: 'GET', url: '/captures' })).json<
        CaptureResponseDto[]
      >();
      expect(listed[0]?.name).toBe('respec A — full magic');

      await app.close();
    });

    it('should clear the name to null when given an empty value', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId } = await seedOneCapture(db, { name: 'respec A' });

      const response = await app.inject({
        method: 'PATCH',
        url: `/captures/${String(seedCaptureId)}/name`,
        payload: { name: '' },
      });

      expect(response.statusCode).toBe(204);
      const listed = (await app.inject({ method: 'GET', url: '/captures' })).json<
        CaptureResponseDto[]
      >();
      // Null, not '' — "unnamed" has exactly one representation on the row.
      expect(listed[0]?.name).toBeNull();

      await app.close();
    });

    it('should answer 404 for an id no capture carries', async () => {
      const { app, db } = await makeSut();
      await seedOneCapture(db);

      const response = await app.inject({
        method: 'PATCH',
        url: '/captures/999999/name',
        payload: { name: 'respec A' },
      });

      expect(response.statusCode).toBe(404);

      await app.close();
    });
  });

  describe('DELETE /captures/:id', () => {
    it('should remove the capture and leave the others in place', async () => {
      const { app, db } = await makeSut();
      const { seedCaptureId: doomedId, seedSnapshotId } = await seedOneCapture(db);
      const { seedCaptureId: survivorId } = await seedOneCapture(db, {
        gameSnapshotId: seedSnapshotId,
        fileSha256: 'b'.repeat(64),
        startedAt: new Date('2026-01-03T00:00:00.000Z'),
      });

      const response = await app.inject({
        method: 'DELETE',
        url: `/captures/${String(doomedId)}`,
      });

      expect(response.statusCode).toBe(204);
      const listed = (await app.inject({ method: 'GET', url: '/captures' })).json<
        CaptureResponseDto[]
      >();
      expect(listed.map((row) => row.id)).toEqual([survivorId]);

      await app.close();
    });

    it('should answer 404 for an id no capture carries', async () => {
      const { app, db } = await makeSut();
      await seedOneCapture(db);

      const response = await app.inject({ method: 'DELETE', url: '/captures/999999' });

      expect(response.statusCode).toBe(404);

      await app.close();
    });
  });
});
