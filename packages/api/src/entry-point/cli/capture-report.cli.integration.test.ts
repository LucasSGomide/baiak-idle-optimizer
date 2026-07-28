import { mkdtemp, readFile, readdir } from 'node:fs/promises';

import type * as CaptureReportCliModule from './capture-report.cli';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { IntegrationTestHarness } from '../../config/database/integration-test.harness';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { seedCaptureStatFactory } from '../../infrastructure/dao/capture-report.drizzle.dao.integration.mock';
import {
  seedCaptureFactory,
  seedCharacterWithSnapshotsFactory,
  seedHuntFactory,
} from '../../infrastructure/dao/capture.drizzle.dao.integration.mock';

const CAPTURE_START = new Date('2026-07-25T00:43:35.484Z');

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const measurementsRoot = await mkdtemp(join(tmpdir(), 'measurements-'));

  // The CLI boots the real `AppModule`, which reads its config from the environment — that is the
  // whole point of exercising it here rather than calling the use case.
  process.env['DATABASE_URL'] = harness.connectionUri;
  process.env['MEASUREMENTS_ROOT'] = measurementsRoot;
  process.env['CAPTURE_STORAGE_ROOT'] = join(measurementsRoot, 'captures');

  return { harness, db: harness.db, measurementsRoot, captureReport: loadCli() };
}

/**
 * `ConfigModule.forRoot()` snapshots `process.env` when `app.module.ts` is **imported**, not when
 * the context is created — so a top-level import of the CLI would have frozen the developer's
 * `.env` before the container URI existed. Resetting the registry and requiring it here is what
 * lets the real command boot against the test container.
 */
function loadCli() {
  jest.resetModules();

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('./capture-report.cli') as typeof CaptureReportCliModule).captureReport;
}

async function seedReportedCapture(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  const { seedHuntId } = await seedHuntFactory(db, seedSnapshotId, 'Glooth Bandit');
  const { seedCharacterId } = await seedCharacterWithSnapshotsFactory(db, {
    gameSnapshotId: seedSnapshotId,
    name: 'Finorio',
    vocation: 'paladin',
    snapshots: [],
  });
  const { seedCaptureId } = await seedCaptureFactory(db, {
    gameSnapshotId: seedSnapshotId,
    fileSha256: 'a'.repeat(64),
    huntId: seedHuntId,
    startedAt: CAPTURE_START,
    endedAt: new Date('2026-07-25T02:46:00.000Z'),
    memberCharacterIds: [seedCharacterId],
  });

  for (const segment of ['boss', 'trash', 'all'] as const) {
    await seedCaptureStatFactory(db, {
      captureId: seedCaptureId,
      segment,
      characterId: seedCharacterId,
      element: 'holy',
      damage: 3_643_496,
      hits: 8488,
      crits: 326,
      kills: 953,
    });
    await seedCaptureStatFactory(db, {
      captureId: seedCaptureId,
      segment,
      characterId: seedCharacterId,
      healingDone: 14_004,
      healingReceived: 455_298,
      manaRestored: 228_800,
    });
    await seedCaptureStatFactory(db, {
      captureId: seedCaptureId,
      segment,
      durationMs: 7_380_000,
      xp: 11_462_052,
      gold: 3_640_716,
    });
  }

  return { seedCaptureId };
}

describe('capture:report CLI (integration)', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should write a markdown measurement carrying the report sections', async () => {
    const { db, measurementsRoot, captureReport } = await makeSut();
    const { seedCaptureId } = await seedReportedCapture(db);

    await captureReport(String(seedCaptureId), undefined);

    const written = await readdir(measurementsRoot);
    // Named from the capture's own date and hunt, not from today.
    expect(written).toContain('2026-07-25-glooth-bandit.md');

    const markdown = await readFile(join(measurementsRoot, '2026-07-25-glooth-bandit.md'), 'utf8');
    expect(markdown).toContain('# Combat log report — Glooth Bandit');
    expect(markdown).toContain('## boss');
    expect(markdown).toContain('## trash');
    expect(markdown).toContain('### Damage by actor');
    expect(markdown).toContain('### Damage by element per actor');
    expect(markdown).toContain('### Sustain and damage taken');
    expect(markdown).toContain('3,643,496');
    // The crit caveat travels with the numbers — no crit figure is published bare.
    expect(markdown).toContain('Crit rate is disputed');
  });

  it('should refuse to overwrite an existing measurement', async () => {
    const { db, measurementsRoot, captureReport } = await makeSut();
    const { seedCaptureId } = await seedReportedCapture(db);

    await captureReport(String(seedCaptureId), undefined);

    await expect(captureReport(String(seedCaptureId), undefined)).rejects.toThrow('already exists');

    // A label is the way to record a second run of the same hunt on the same day.
    await captureReport(String(seedCaptureId), 'post respec');

    const written = await readdir(measurementsRoot);
    expect(written.sort()).toEqual([
      '2026-07-25-glooth-bandit-post-respec.md',
      '2026-07-25-glooth-bandit.md',
    ]);
  });

  it('should reject a capture id that does not exist rather than writing an empty file', async () => {
    const { measurementsRoot, captureReport } = await makeSut();

    await expect(captureReport('999999', undefined)).rejects.toThrow('999999');
    await expect(readdir(measurementsRoot)).resolves.toEqual([]);
  });
});
