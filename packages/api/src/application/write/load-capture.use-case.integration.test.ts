import { mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { and, asc, eq, inArray } from 'drizzle-orm';

import { capture, combatEvent, wave, waveStat } from '../../config/database/schemas/capture.schema';
import { character, characterSnapshot } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { missileAbility } from '../../config/database/schemas/missile-ability.schema';
import { seedMissileAbilities } from '../../config/database/seeders/missile-ability.seeder';
import type { ReferenceSources } from '../../config/database/seeders/reference-source.type';
import {
  MOCK_HUNT,
  seedHuntFactory,
} from '../../config/database/schemas/hunt.schema.integration.mock';
import { firstRow, IntegrationTestSetup } from '../../config/database/integration-test.setup';
import type { LoadCaptureResultType } from './load-capture.use-case';
import type { EnvironmentConfig } from '../../config/environment.config';
import { DATABASE } from '../../config/modules/database.module';
import { CAPTURE_REPOSITORY } from '../../domain/repository/capture.repository';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCharacterDao } from '../../infrastructure/dao/character.drizzle.dao';
import { DrizzleMissileAbilityDao } from '../../infrastructure/dao/missile-ability.drizzle.dao';
import { DrizzleCaptureRepository } from '../../infrastructure/repository/capture.drizzle.repository';
import { LocalCaptureAdapter } from '../../infrastructure/adapter/capture.local.adapter';
import { CHARACTER_DAO } from '../dao/character.dao';
import { MISSILE_ABILITY_DAO } from '../dao/missile-ability.dao';
import { CAPTURE_PORT } from '../port/capture.port';
import {
  mockLogTextFrame,
  mockLogWaveFrame,
  MOCK_CAPTURE_START_MS,
  MOCK_COMBATLOG_ENTRIES,
} from './capture-frame.mock';
import {
  attributedHuntFixtureLines,
  bossRunFixtureLines,
  huntFixtureLines,
  ATTRIBUTED_BASIC_AMOUNT,
  ATTRIBUTED_BASIC_MISSILE_ID,
  ATTRIBUTED_BASIC_TARGET_ID,
  ATTRIBUTED_SPELL_AMOUNT,
  ATTRIBUTED_SPELL_MISSILE_ID,
  ATTRIBUTED_SPELL_TARGET_ID,
  BOSS_ATTACK_TICK_COUNT,
  BOSS_COMBAT_ENTRY_COUNT,
  BOSS_KILL_AT_MS,
  HUNT_CYCLES,
  HUNT_WAVES_PER_CYCLE,
} from './capture-window.integration.mock';
import { LoadCaptureUseCase } from './load-capture.use-case';

/** A fresh load always writes a capture; `captureId` is only absent on the already-loaded path. */
function loadedId(result: LoadCaptureResultType): number {
  if (result.captureId === undefined) {
    throw new Error('Expected a fresh load to have written a capture');
  }

  return result.captureId;
}

/** The window every test loads. Each `makeSut` gets its own temp root, so the name may be fixed. */
const MOCK_WINDOW_UUID = '0f3c1d9e-6a2b-4c8f-9d10-7e5b4a2c1f66';

async function makeSut(props?: { combatEntries?: Record<string, unknown>[]; lines?: string[] }) {
  const harness = await IntegrationTestSetup.getInstance();
  const workspace = await mkdtemp(join(tmpdir(), 'capture-load-'));
  const mockStorageRoot = join(workspace, 'stored');
  const mockTempRoot = join(workspace, 'temp');

  await mkdir(mockTempRoot, { recursive: true });
  // Written where a recording window would have built it up, so the loader's only input is a uuid.
  await writeFile(
    join(mockTempRoot, `${MOCK_WINDOW_UUID}.ndjson`),
    `${(props?.lines ?? huntFixtureLines(props?.combatEntries)).join('\n')}\n`,
    'utf8',
  );

  const module = await Test.createTestingModule({
    providers: [
      LoadCaptureUseCase,
      { provide: CAPTURE_PORT, useClass: LocalCaptureAdapter },
      { provide: CAPTURE_REPOSITORY, useClass: DrizzleCaptureRepository },
      { provide: CHARACTER_DAO, useClass: DrizzleCharacterDao },
      { provide: MISSILE_ABILITY_DAO, useClass: DrizzleMissileAbilityDao },
      { provide: DATABASE, useValue: harness.db },
      {
        provide: ConfigService,
        useValue: new ConfigService<EnvironmentConfig, true>({
          CAPTURE_STORAGE_ROOT: mockStorageRoot,
          CAPTURE_TEMP_ROOT: mockTempRoot,
        } as unknown as Record<string, unknown>),
      },
    ],
  }).compile();

  return {
    sut: module.get(LoadCaptureUseCase),
    harness,
    db: harness.db,
    mockStorageRoot,
    mockTempRoot,
    mockWindowUuid: MOCK_WINDOW_UUID,
  };
}

/** The party the fixture's `combatlog` entries name — a paladin dealing and taking damage. */
async function seedParty(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const row = firstRow(
    await db
      .insert(character)
      .values({ gameId: 'any-game-id', name: 'Finório', vocation: Vocation.PALADIN })
      .returning({ id: character.id }),
  );

  return row.id;
}

/** A second party member, so a heal has both a healer and a beneficiary to resolve onto. */
async function seedPartyMember(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  props: { name: string; vocation: Vocation },
) {
  const row = firstRow(
    await db
      .insert(character)
      .values({ gameId: `any-game-id-${props.name}`, name: props.name, vocation: props.vocation })
      .returning({ id: character.id }),
  );

  return row.id;
}

async function seedSnapshot(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  props: { characterId: number; gameSnapshotId: number; capturedAt: Date; buildHash: string },
) {
  const row = firstRow(
    await db
      .insert(characterSnapshot)
      .values({ ...props, lastSeenAt: props.capturedAt, level: 180 })
      .returning({ id: characterSnapshot.id }),
  );

  return row.id;
}

/**
 * The reference rows a load needs: a `game_snapshot` for provenance, and the `hunt` the fixture's
 * `joined` frame names — a capture that resolves no hunt is refused rather than stored with a null
 * one (roadmap 21).
 */
async function seedWorld(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  await seedHuntFactory(db, seedSnapshotId);
  // The measured missile → ability map. Without it nothing is attributable, which is a real state
  // and the one every capture loaded before roadmap 52 was in.
  await seedMissileAbilities({ db, sources: {} as ReferenceSources, snapshotId: seedSnapshotId });

  return seedSnapshotId;
}

describe('LoadCaptureUseCase (integration)', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('execute', () => {
    it('should write one capture row and one wave row per announcement', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const result = await sut.execute(mockWindowUuid);

      expect(result.alreadyLoaded).toBe(false);
      expect(result.waveCount).toBe(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE);
      // Only the truncated tail was unusable.
      expect(result.skippedLines).toBe(1);

      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE);
    });

    it('should store a hunt capture as a hunt, with the hunt it named', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.kind).toBe(CaptureKind.HUNT);
      expect(row.huntId).not.toBeNull();
    });

    it('should store a standalone boss run as a boss run, with no hunt', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: bossRunFixtureLines() });
      await seedWorld(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      // The file names `Cobras` — in an announcement that arrives once the boss is already dead.
      expect(row.kind).toBe(CaptureKind.BOSS_RUN);
      expect(row.huntId).toBeNull();
    });

    /**
     * Roadmap 50's whole point. The fixture holds 16 combat entries and 8 attack ticks, none of
     * them inside an announced wave — before the synthetic phase existed every one was counted into
     * `noWave` and dropped, which is how captures 68 and 70 loaded as literally zero events.
     */
    it('should attribute a boss run’s combat to the one synthetic phase, dropping none', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: bossRunFixtureLines() });
      await seedWorld(db);
      await seedParty(db);

      const result = await sut.execute(mockWindowUuid);
      const captureId = loadedId(result);

      expect(result.droppedEvents).toBe(0);
      expect(result.combatEventCount).toBe(BOSS_COMBAT_ENTRY_COUNT);
      expect(result.attackTickCount).toBe(BOSS_ATTACK_TICK_COUNT);

      const waveRows = await db.select().from(wave).where(eq(wave.captureId, captureId));
      const phase = firstRow(waveRows.filter((row) => row.waveNo === 0));

      expect(phase.startedAt).toEqual(new Date(MOCK_CAPTURE_START_MS));
      expect(phase.endedAt).toEqual(new Date(BOSS_KILL_AT_MS));

      const events = await db
        .select()
        .from(combatEvent)
        .where(inArray(combatEvent.waveId, [phase.id]));
      expect(events).toHaveLength(BOSS_COMBAT_ENTRY_COUNT);
    });

    it('should not mark the synthetic phase as a boss wave, which every report splits on', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: bossRunFixtureLines() });
      await seedWorld(db);
      await seedParty(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const bossWaves = await db
        .select()
        .from(wave)
        .where(and(eq(wave.captureId, captureId), eq(wave.isBoss, true)));

      expect(bossWaves).toEqual([]);
    });

    it('should bound each wave by the next announcement and leave the last one open', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const rows = await db
        .select()
        .from(wave)
        .where(eq(wave.captureId, captureId))
        .orderBy(asc(wave.cycle), asc(wave.waveNo));

      expect(firstRow(rows).startedAt).toEqual(new Date(MOCK_CAPTURE_START_MS));
      expect(firstRow(rows).endedAt).toEqual(new Date(MOCK_CAPTURE_START_MS + 14_000));
      expect(rows.at(-1)?.endedAt).toBeNull();
    });

    it('should number the cycles so a repeated wave number does not collide', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const rows = await db.select().from(wave).where(eq(wave.captureId, captureId));

      expect(new Set(rows.map((row) => row.cycle))).toEqual(new Set([1, 2]));
      expect(rows.filter((row) => row.waveNo === 1)).toHaveLength(HUNT_CYCLES);
      // The stage boss is wave 10 of 10, once per cycle.
      expect(rows.filter((row) => row.isBoss)).toHaveLength(HUNT_CYCLES);
    });

    it('should keep only the content-addressed copy once the load succeeds', async () => {
      const { sut, db, mockStorageRoot, mockTempRoot, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      // The window's file is gone; the file named by its own sha256 is what remains.
      await expect(readdir(mockTempRoot)).resolves.toEqual([]);
      await expect(readdir(mockStorageRoot)).resolves.toEqual([`${row.fileSha256}.ndjson`]);
    });

    it('should leave exactly one capture row when the same bytes are loaded twice', async () => {
      const { sut, db, mockTempRoot, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      await sut.execute(mockWindowUuid);
      // A second window recording the same bytes — the first window's file is already gone, and
      // the uuid is only a filename, so re-recording is the only way to reach this path.
      const secondUuid = 'a2c1f66e-4c8f-9d10-6a2b-0f3c1d9e7e5b';
      await writeFile(
        join(mockTempRoot, `${secondUuid}.ndjson`),
        `${huntFixtureLines().join('\n')}\n`,
        'utf8',
      );

      const second = await sut.execute(secondUuid);

      // Deleted on the already-loaded path too, rather than left for the boot sweep.
      await expect(readdir(mockTempRoot)).resolves.toEqual([]);
      expect(second).toEqual({
        // The re-load short-circuits on the aggregate, which carries no surrogate id.
        captureId: undefined,
        waveCount: 0,
        combatEventCount: 0,
        castCount: 0,
        attackTickCount: 0,
        yieldCount: 0,
        levelupCount: 0,
        memberCount: 0,
        skippedLines: 0,
        droppedEvents: 0,
        attributedSources: 0,
        alreadyLoaded: true,
      });
      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE);
    });

    it('should persist every combat entry on the wave that was live at its timestamp', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);
      await seedParty(db);

      const result = await sut.execute(mockWindowUuid);

      // Two entries per wave, every one of them resolvable to the seeded paladin.
      expect(result.combatEventCount).toBe(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 2);
      expect(result.droppedEvents).toBe(0);

      const waveIds = new Set((await db.select({ id: wave.id }).from(wave)).map((row) => row.id));
      const rows = await db.select().from(combatEvent);
      expect(rows).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 2);
      expect(rows.every((row) => waveIds.has(row.waveId))).toBe(true);
    });

    it('should drop combat entries rather than fail when no character matches their vocation', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);

      const result = await sut.execute(mockWindowUuid);

      expect(result.combatEventCount).toBe(0);
      expect(result.droppedEvents).toBe(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 2);
      // The capture itself still loaded — the waves are worth keeping.
      expect(await db.select().from(capture)).toHaveLength(1);
      expect(await db.select().from(wave)).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE);
    });

    it('should link the snapshots bracketing the capture and read as homogeneous', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      const seedSnapshotId = await seedWorld(db);
      const characterId = await seedParty(db);
      const before = await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS - 60_000),
        buildHash: 'a'.repeat(64),
      });
      const after = await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS + 10_000_000),
        buildHash: 'a'.repeat(64),
      });

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.startSnapshotId).toBe(before);
      expect(row.endSnapshotId).toBe(after);
      expect(row.isHeterogeneous).toBe(false);
      expect(row.heterogeneityReason).toBeNull();
    });

    it('should stay one row and flag a build change when the bracketing hashes differ', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      const seedSnapshotId = await seedWorld(db);
      const characterId = await seedParty(db);
      await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS - 60_000),
        buildHash: 'a'.repeat(64),
      });
      await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS + 10_000_000),
        buildHash: 'b'.repeat(64),
      });

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const rows = await db.select().from(capture);
      // Flag, do not split — one capture row, carrying the reason.
      expect(rows).toHaveLength(1);
      expect(firstRow(rows)).toEqual(
        expect.objectContaining({
          id: captureId,
          isHeterogeneous: true,
          heterogeneityReason: 'build_change',
        }),
      );
    });

    it('should load with a null start snapshot when none precedes the capture', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      const seedSnapshotId = await seedWorld(db);
      const characterId = await seedParty(db);
      await seedSnapshot(db, {
        characterId,
        gameSnapshotId: seedSnapshotId,
        capturedAt: new Date(MOCK_CAPTURE_START_MS + 10_000_000),
        buildHash: 'a'.repeat(64),
      });

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.startSnapshotId).toBeNull();
      expect(row.endSnapshotId).not.toBeNull();
    });

    it('should resolve a heal target onto the healed party member', async () => {
      const druidHeal = { ...MOCK_COMBATLOG_ENTRIES.healOther, target: 'Finório' };
      const { sut, db, mockWindowUuid } = await makeSut({ combatEntries: [druidHeal] });
      await seedWorld(db);
      const paladinId = await seedParty(db);
      const druidId = await seedPartyMember(db, { name: 'Nihilus', vocation: Vocation.DRUID });

      await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      expect(rows).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE);
      // The actor is the healer, the target is the beneficiary — the two are different columns
      // because `healing_received` cannot be derived from the actor alone.
      expect(rows.every((row) => row.characterId === druidId)).toBe(true);
      expect(rows.every((row) => row.targetCharacterId === paladinId)).toBe(true);
    });

    it('should leave the heal target null when the healed name is in no party', async () => {
      const strangerHeal = { ...MOCK_COMBATLOG_ENTRIES.healOther, target: 'Someone Else' };
      const { sut, db, mockWindowUuid } = await makeSut({ combatEntries: [strangerHeal] });
      await seedWorld(db);
      await seedParty(db);
      await seedPartyMember(db, { name: 'Nihilus', vocation: Vocation.DRUID });

      const result = await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      // Counted, never guessed: the heal still happened and is still the healer's, so it is not a
      // dropped event — only its beneficiary is unknown.
      expect(rows).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE);
      expect(result.droppedEvents).toBe(0);
      expect(rows.every((row) => row.targetCharacterId === null)).toBe(true);
    });

    it('should materialize wave_stat in the same load, matching the events it wrote', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);
      const paladinId = await seedParty(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const waveIds = (
        await db.select({ id: wave.id }).from(wave).where(eq(wave.captureId, captureId))
      ).map((row) => row.id);
      const rows = await db.select().from(waveStat).where(inArray(waveStat.waveId, waveIds));

      // Each wave carries one `dealt` (holy) and one `taken` (physical) from the same paladin.
      expect(rows).toHaveLength(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 2);
      expect(rows.every((row) => row.characterId === paladinId)).toBe(true);
      expect(rows.filter((row) => row.element === 'holy')).toEqual(
        expect.arrayContaining([expect.objectContaining({ damage: 247, hits: 1 })]),
      );
      expect(rows.filter((row) => row.element === 'physical')).toEqual(
        expect.arrayContaining([expect.objectContaining({ damage: 0, damageTaken: 349 })]),
      );
    });

    it('should record the stored file path and the hunt key from the joined frame', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      const seedSnapshotId = await seedWorld(db);

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.fileSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(row.filePath).toContain(`${row.fileSha256}.ndjson`);
      expect(row.huntId).not.toBeNull();
      expect(seedSnapshotId).toBeDefined();
    });

    /**
     * Roadmap 19 gated buffering on Record, so a window opened after the room was joined carries no
     * `joined` frame. The wave announcements are the only thing left naming the hunt.
     */
    it('should resolve the hunt from the wave announcements when the capture has no joined frame', async () => {
      const { sut, db, mockTempRoot, mockWindowUuid } = await makeSut();
      await seedWorld(db);
      await writeFile(
        join(mockTempRoot, `${mockWindowUuid}.ndjson`),
        [
          mockLogWaveFrame({ w: 1, at: MOCK_CAPTURE_START_MS }),
          mockLogWaveFrame({ w: 2, at: MOCK_CAPTURE_START_MS + 10_000 }),
        ].join('\n'),
        'utf8',
      );
      const huntRow = firstRow(
        await db.select({ id: hunt.id }).from(hunt).where(eq(hunt.gameKey, MOCK_HUNT.gameKey)),
      );

      const captureId = loadedId(await sut.execute(mockWindowUuid));

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.huntId).toBe(huntRow.id);
    });

    /**
     * `combat_event` batches at 2,000 rows per statement to stay under Postgres's bind-parameter
     * ceiling, and `foe_instance_id` widened the row. A hunt is ~40× the diagnostic capture, so the
     * chunking is exercised rather than assumed.
     */
    it('should load a capture whose events exceed one insert batch', async () => {
      const entriesPerWave = 101;
      const { sut, db, mockWindowUuid } = await makeSut({
        combatEntries: Array.from({ length: entriesPerWave }, (_each, index) => ({
          ...MOCK_COMBATLOG_ENTRIES.dealt,
          amount: 100 + index,
        })),
      });
      await seedWorld(db);
      await seedParty(db);

      const expected = HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * entriesPerWave;
      const result = await sut.execute(mockWindowUuid);

      expect(expected).toBeGreaterThan(2_000);
      expect(result.combatEventCount).toBe(expected);
      expect(await db.select().from(combatEvent)).toHaveLength(expected);
    });

    it('should write the per-mob id onto every hit a combatlog entry matched', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: attributedHuntFixtureLines() });
      await seedWorld(db);
      await seedParty(db);

      await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      const byAmount = (amount: number) => rows.filter((row) => row.amount === amount);

      expect(
        byAmount(ATTRIBUTED_SPELL_AMOUNT).every(
          (row) => row.foeInstanceId === ATTRIBUTED_SPELL_TARGET_ID,
        ),
      ).toBe(true);
      expect(
        byAmount(ATTRIBUTED_BASIC_AMOUNT).every(
          (row) => row.foeInstanceId === ATTRIBUTED_BASIC_TARGET_ID,
        ),
      ).toBe(true);
      // `taken` is the party being hit — its `fx.hit` names no mob, so it stays null.
      expect(
        rows.filter((row) => row.kind === 'taken').every((row) => row.foeInstanceId === null),
      ).toBe(true);
    });

    it('should separate two mobs sharing a display name into two foe instance ids', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: attributedHuntFixtureLines() });
      await seedWorld(db);
      await seedParty(db);

      await sut.execute(mockWindowUuid);

      const dealt = (await db.select().from(combatEvent)).filter((row) => row.kind === 'dealt');

      expect(new Set(dealt.map((row) => row.foeName))).toEqual(new Set(['Glooth Brigand']));
      expect(new Set(dealt.map((row) => row.foeInstanceId))).toEqual(
        new Set([ATTRIBUTED_SPELL_TARGET_ID, ATTRIBUTED_BASIC_TARGET_ID]),
      );
    });

    /**
     * A capture whose recorder discarded `hit` is not a capture whose game sent none, and the
     * difference has to survive the load: it carries the same rows it always did, with nothing
     * invented in the new column.
     */
    it('should leave every foe instance id null when the recorder dropped fx.hit', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({
        lines: attributedHuntFixtureLines({ fxDrop: ['effect', 'death', 'projectile', 'hit'] }),
      });
      await seedWorld(db);
      await seedParty(db);

      const result = await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      expect(result.combatEventCount).toBe(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 3);
      expect(rows.every((row) => row.foeInstanceId === null)).toBe(true);
    });

    it('should attribute the spell and the swing, and leave the melee entry unattributed', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: attributedHuntFixtureLines() });
      await seedWorld(db);
      await seedParty(db);
      const spellRow = firstRow(
        await db
          .select()
          .from(missileAbility)
          .where(eq(missileAbility.missileId, ATTRIBUTED_SPELL_MISSILE_ID)),
      );
      const basicRow = firstRow(
        await db
          .select()
          .from(missileAbility)
          .where(eq(missileAbility.missileId, ATTRIBUTED_BASIC_MISSILE_ID)),
      );

      const result = await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      const perWave = HUNT_CYCLES * HUNT_WAVES_PER_CYCLE;
      const attributedAs = (kind: string, abilityId: number) =>
        rows.filter((row) => row.sourceKind === kind && row.abilityId === abilityId);

      expect(result.attributedSources).toBe(perWave * 2);
      expect(attributedAs('spell', spellRow.id)).toHaveLength(perWave);
      expect(attributedAs('basic', basicRow.id)).toHaveLength(perWave);
      // `taken` is the party being hit. No projectile, no source — and that is the correct answer,
      // not a gap: the knight's melee hits come out exactly like this.
      expect(
        rows
          .filter((row) => row.kind === 'taken')
          .every((row) => row.sourceKind === null && row.abilityId === null),
      ).toBe(true);
    });

    /**
     * The gate. A capture whose recorder discarded `projectile` cannot be attributed and must load
     * exactly as it does today — same rows, both new columns null.
     */
    it('should attribute nothing when the recorder dropped fx.projectile', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({
        lines: attributedHuntFixtureLines({ fxDrop: ['effect', 'death', 'projectile'] }),
      });
      await seedWorld(db);
      await seedParty(db);

      const result = await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      expect(result.attributedSources).toBe(0);
      expect(result.combatEventCount).toBe(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 3);
      expect(rows.every((row) => row.sourceKind === null && row.abilityId === null)).toBe(true);
    });

    /**
     * The 72 captures recorded before 2.6.0. The frames were dropped before storage, so they can
     * never be attributed — and loading one must still produce exactly what it always has.
     */
    it('should load a pre-2.6.0 capture unchanged, attributing nothing', async () => {
      const { sut, db, mockWindowUuid } = await makeSut();
      await seedWorld(db);
      await seedParty(db);

      const result = await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      expect(result.attributedSources).toBe(0);
      expect(result.combatEventCount).toBe(HUNT_CYCLES * HUNT_WAVES_PER_CYCLE * 2);
      expect(
        rows.every(
          (row) => row.sourceKind === null && row.abilityId === null && row.foeInstanceId === null,
        ),
      ).toBe(true);
    });

    it('should attribute nothing when the missile map has not been seeded', async () => {
      const { sut, db, mockWindowUuid } = await makeSut({ lines: attributedHuntFixtureLines() });
      const { seedSnapshotId } = await seedGameSnapshotFactory(db);
      await seedHuntFactory(db, seedSnapshotId);
      await seedParty(db);

      const result = await sut.execute(mockWindowUuid);

      const rows = await db.select().from(combatEvent);
      expect(result.attributedSources).toBe(0);
      // The per-mob id does not depend on the map, so it is still there — the two halves of the
      // `fx` channel are independently useful.
      expect(rows.some((row) => row.foeInstanceId !== null)).toBe(true);
      expect(rows.every((row) => row.sourceKind === null)).toBe(true);
    });

    it('should refuse a capture that names no hunt rather than storing a null one', async () => {
      const { sut, db, mockTempRoot, mockWindowUuid } = await makeSut();
      await seedWorld(db);
      await writeFile(
        join(mockTempRoot, `${mockWindowUuid}.ndjson`),
        mockLogTextFrame({ at: MOCK_CAPTURE_START_MS }),
        'utf8',
      );

      await expect(sut.execute(mockWindowUuid)).rejects.toThrow(BadRequestException);

      expect(await db.select().from(capture)).toHaveLength(0);
    });
  });
});
