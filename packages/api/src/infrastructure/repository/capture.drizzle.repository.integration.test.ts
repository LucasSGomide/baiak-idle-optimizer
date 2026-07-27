import { asc, eq } from 'drizzle-orm';

import { capture, combatEvent, wave } from '../../config/database/schemas/capture.schema';
import { character } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { monster } from '../../config/database/schemas/monster.schema';
import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import { Capture, type CapturePropsType } from '../../domain/aggregate/capture.aggregate';
import { CombatEvent } from '../../domain/entity/combat-event.entity';
import { Wave } from '../../domain/entity/wave.entity';
import type { AttributedCombatEventType } from '../../domain/repository/capture.repository';
import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCaptureRepository } from './capture.drizzle.repository';

const START = new Date('2026-01-01T00:00:00.000Z');

type AttributedOverridesType = {
  characterId: number;
  waveIndex?: number;
  kind?: CombatEventKind;
  foeName?: string;
  amount?: number;
};

function attributed(overrides: AttributedOverridesType): AttributedCombatEventType {
  return {
    waveIndex: overrides.waveIndex ?? 0,
    characterId: overrides.characterId,
    event: CombatEvent.create({
      kind: overrides.kind ?? CombatEventKind.DEALT,
      vocation: Vocation.PALADIN,
      foeName: overrides.foeName,
      element: Element.HOLY,
      amount: overrides.amount ?? 247,
      hp: undefined,
      mana: undefined,
      crit: false,
      fatal: false,
      killed: false,
      at: new Date('2026-01-01T00:00:05.000Z'),
    }),
  };
}

type MakeSutPropsType = {
  overrides?: Partial<CapturePropsType>;
};

async function makeSut(props?: MakeSutPropsType) {
  const harness = await IntegrationTestHarness.getInstance();
  const sut = new DrizzleCaptureRepository(harness.db);

  const mockWaves = [
    Wave.create({
      cycle: 1,
      waveNo: 9,
      isBoss: false,
      startedAt: START,
      endedAt: new Date('2026-01-01T00:00:14.000Z'),
    }),
    Wave.create({
      cycle: 1,
      waveNo: 10,
      isBoss: true,
      startedAt: new Date('2026-01-01T00:00:14.000Z'),
      endedAt: undefined,
    }),
  ];

  const buildCapture = (overrides?: Partial<CapturePropsType>) =>
    Capture.create({
      fileSha256: 'a'.repeat(64),
      filePath: '/any-capture-root/aaaa.ndjson',
      userscriptVersion: '1.3.0',
      huntGameKey: undefined,
      startedAt: START,
      endedAt: new Date('2026-01-01T02:03:00.000Z'),
      waves: mockWaves,
      ...props?.overrides,
      ...overrides,
    });

  return { sut, harness, db: harness.db, buildCapture, mockCapture: buildCapture() };
}

/** `capture.game_snapshot_id` is NOT NULL, so a reference bundle must exist before any load. */
async function seedGameSnapshot(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  return seedSnapshotId;
}

/** `combat_event.character_id` FKs into `character`, so an actor must exist to attribute to. */
async function seedCharacter(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const row = firstRow(
    await db
      .insert(character)
      .values({ gameId: 'any-game-id', name: 'Finório', vocation: Vocation.PALADIN })
      .returning({ id: character.id }),
  );

  return row.id;
}

describe('DrizzleCaptureRepository', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('save', () => {
    it('should persist the capture with one row per wave', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      const { captureId, waveCount } = await sut.save(mockCapture);

      expect(waveCount).toBe(2);

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow).toEqual(
        expect.objectContaining({
          fileSha256: 'a'.repeat(64),
          userscriptVersion: '1.3.0',
          startedAt: START,
        }),
      );

      const waveRows = await db.select().from(wave).where(eq(wave.captureId, captureId));
      expect(waveRows).toHaveLength(2);
      expect(waveRows.map((row) => [row.waveNo, row.isBoss])).toEqual(
        expect.arrayContaining([
          [9, false],
          [10, true],
        ]),
      );
      // The final wave of a capture is still open — the recording stopped first.
      expect(waveRows.find((row) => row.waveNo === 10)?.endedAt).toBeNull();
    });

    it('should resolve the hunt game key onto its reference row', async () => {
      const { sut, db, buildCapture } = await makeSut();
      const snapshotId = await seedGameSnapshot(db);
      const huntRow = firstRow(
        await db
          .insert(hunt)
          .values({
            gameKey: 'glooth-cave',
            name: 'Glooth Bandit',
            minLevel: 150,
            firstSeenSnapshotId: snapshotId,
            lastSeenSnapshotId: snapshotId,
          })
          .returning({ id: hunt.id }),
      );

      const { captureId } = await sut.save(buildCapture({ huntGameKey: 'glooth-cave' }));

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBe(huntRow.id);
    });

    it('should leave the hunt null when the key has no reference row, rather than failing the load', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      const { captureId } = await sut.save(buildCapture({ huntGameKey: 'not-a-seeded-hunt' }));

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBeNull();
    });

    it('should leave no capture row behind when the wave insert fails mid-transaction', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      // Two waves with the same (cycle, wave_no) violate the unique constraint on the second row,
      // after the capture row has already been inserted inside the same transaction.
      const duplicated = Wave.create({
        cycle: 1,
        waveNo: 1,
        isBoss: false,
        startedAt: START,
        endedAt: undefined,
      });

      await expect(sut.save(buildCapture({ waves: [duplicated, duplicated] }))).rejects.toThrow(
        'Failed to persist capture',
      );

      expect(await db.select().from(capture)).toEqual([]);
    });

    it('should reject a second capture carrying the same file sha256', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      await sut.save(mockCapture);

      await expect(sut.save(mockCapture)).rejects.toThrow('Failed to persist capture');
      expect(await db.select().from(capture)).toHaveLength(1);
    });
  });

  describe('saveCombatEvents', () => {
    it('should resolve a foe display name onto its monster row', async () => {
      const { sut, db, mockCapture } = await makeSut();
      const snapshotId = await seedGameSnapshot(db);
      const monsterRow = firstRow(
        await db
          .insert(monster)
          .values({
            gameKey: 'glooth_bandit',
            name: 'Glooth Bandit',
            hp: 1200,
            exp: 950,
            firstSeenSnapshotId: snapshotId,
            lastSeenSnapshotId: snapshotId,
          })
          .returning({ id: monster.id }),
      );
      const characterId = await seedCharacter(db);
      const { captureId } = await sut.save(mockCapture);

      await sut.saveCombatEvents(captureId, [
        attributed({ foeName: 'Glooth Bandit', characterId }),
        // The boss variant appends ` Boss` and has no monster row.
        attributed({ foeName: 'Glooth Bandit Boss', characterId }),
      ]);

      const rows = await db.select().from(combatEvent).orderBy(asc(combatEvent.id));
      expect(rows).toHaveLength(2);
      expect(rows[0]).toEqual(
        expect.objectContaining({ foeName: 'Glooth Bandit', monsterId: monsterRow.id }),
      );
      expect(rows[1]).toEqual(
        expect.objectContaining({ foeName: 'Glooth Bandit Boss', monsterId: null }),
      );
    });

    it('should keep absent fields null rather than coercing them to zero', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const characterId = await seedCharacter(db);
      const { captureId } = await sut.save(mockCapture);

      await sut.saveCombatEvents(captureId, [
        attributed({ characterId, kind: CombatEventKind.HEAL_SELF, amount: 349 }),
      ]);

      const row = firstRow(await db.select().from(combatEvent));
      expect(row).toEqual(
        expect.objectContaining({ amount: 349, hp: null, mana: null, foeName: null }),
      );
    });

    it('should leave no rows behind when one row in the batch is invalid', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const characterId = await seedCharacter(db);
      const { captureId } = await sut.save(mockCapture);

      await expect(
        sut.saveCombatEvents(captureId, [
          attributed({ characterId }),
          // A character that does not exist violates the FK, mid-batch.
          attributed({ characterId: 999_999 }),
        ]),
      ).rejects.toThrow('Failed to persist combat events');

      expect(await db.select().from(combatEvent)).toEqual([]);
    });

    it('should map a wave index onto the wave that was announced at that position', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const characterId = await seedCharacter(db);
      const { captureId } = await sut.save(mockCapture);

      await sut.saveCombatEvents(captureId, [attributed({ characterId, waveIndex: 1 })]);

      const waveRows = await db
        .select()
        .from(wave)
        .where(eq(wave.captureId, captureId))
        .orderBy(asc(wave.startedAt), asc(wave.id));
      const row = firstRow(await db.select().from(combatEvent));

      expect(row.waveId).toBe(waveRows[1]?.id);
    });

    it('should write nothing and report zero for an empty batch', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const { captureId } = await sut.save(mockCapture);

      await expect(sut.saveCombatEvents(captureId, [])).resolves.toBe(0);
      expect(await db.select().from(combatEvent)).toEqual([]);
    });
  });

  describe('findIdBySha256', () => {
    it('should return the id of an already-loaded file', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const { captureId } = await sut.save(mockCapture);

      await expect(sut.findIdBySha256('a'.repeat(64))).resolves.toBe(captureId);
    });

    it('should return undefined for a file that has never been loaded', async () => {
      const { sut } = await makeSut();

      await expect(sut.findIdBySha256('b'.repeat(64))).resolves.toBeUndefined();
    });
  });
});
