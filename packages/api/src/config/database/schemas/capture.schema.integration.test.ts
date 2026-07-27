import { eq, sql } from 'drizzle-orm';

import { PG_ERROR, rejectedDatabaseError } from '../database-error.harness';
import { firstRow, IntegrationTestHarness } from '../integration-test.harness';
import {
  attackTick,
  capture,
  captureMember,
  castEvent,
  combatEvent,
  levelupEvent,
  wave,
  yieldEvent,
} from './capture.schema';
import { character } from './character.schema';
import { seedGameSnapshotFactory } from './game-snapshot.schema.integration.mock';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const mockCapture = {
    fileSha256: 'c'.repeat(64),
    filePath: 'measurements/2026-01-01-any-label.ndjson',
    userscriptVersion: '1.3.0',
    startedAt: new Date('2026-01-01T00:00:00.000Z'),
    endedAt: new Date('2026-01-01T02:03:00.000Z'),
  };

  return { sut: harness.db, harness, mockCapture };
}

async function seedCapture(db: Awaited<ReturnType<typeof makeSut>>['sut']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  const { mockCapture } = await makeSut();

  const captureRow = firstRow(
    await db
      .insert(capture)
      .values({ ...mockCapture, gameSnapshotId: seedSnapshotId })
      .returning({ id: capture.id }),
  );

  const waveRow = firstRow(
    await db
      .insert(wave)
      .values({
        captureId: captureRow.id,
        cycle: 1,
        waveNo: 10,
        isBoss: true,
        startedAt: new Date('2026-01-01T00:02:20.000Z'),
        endedAt: new Date('2026-01-01T00:02:34.000Z'),
      })
      .returning({ id: wave.id }),
  );

  return { captureId: captureRow.id, waveId: waveRow.id, gameSnapshotId: seedSnapshotId };
}

describe('capture, wave and event schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('capture', () => {
    it('should reject a second capture with the same file sha256', async () => {
      const { sut, mockCapture } = await makeSut();
      const { gameSnapshotId } = await seedCapture(sut);

      const error = await rejectedDatabaseError(
        sut.insert(capture).values({
          ...mockCapture,
          filePath: 'measurements/any-other-file.ndjson',
          gameSnapshotId,
        }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('capture_file_sha256_key');
    });

    it('should cascade a capture delete through its waves to their events', async () => {
      const { sut } = await makeSut();
      const { captureId, waveId } = await seedCapture(sut);

      await sut.insert(combatEvent).values({
        waveId,
        kind: 'dealt',
        foeName: 'Glooth Bandit',
        element: 'physical',
        amount: 1200,
        at: new Date('2026-01-01T00:02:22.000Z'),
      });
      await sut.insert(castEvent).values({
        waveId,
        words: 'exori dir san',
        cdMs: 4000,
        gcdMs: 2000,
        groupName: 'attack',
        at: new Date('2026-01-01T00:02:23.000Z'),
      });

      await sut.delete(capture).where(eq(capture.id, captureId));

      expect(await sut.select().from(wave)).toEqual([]);
      expect(await sut.select().from(combatEvent)).toEqual([]);
      expect(await sut.select().from(castEvent)).toEqual([]);
    });
  });

  describe('fx-derived tables', () => {
    it('should cascade a capture delete through its waves to every fx table', async () => {
      const { sut } = await makeSut();
      const { captureId, waveId } = await seedCapture(sut);

      await sut.insert(attackTick).values({
        waveId,
        intervalMs: 1606.425702811245,
        at: new Date('2026-01-01T00:02:24.000Z'),
      });
      await sut
        .insert(yieldEvent)
        .values({ waveId, kind: 'xp', amount: 2280, at: new Date('2026-01-01T00:02:25.000Z') });
      await sut
        .insert(levelupEvent)
        .values({ waveId, level: 180, at: new Date('2026-01-01T00:02:26.000Z') });

      await sut.delete(capture).where(eq(capture.id, captureId));

      expect(await sut.select().from(attackTick)).toEqual([]);
      expect(await sut.select().from(yieldEvent)).toEqual([]);
      expect(await sut.select().from(levelupEvent)).toEqual([]);
    });

    it('should preserve the fractional attack interval rather than truncating it', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);

      await sut.insert(attackTick).values({
        waveId,
        intervalMs: 1606.425702811245,
        at: new Date('2026-01-01T00:02:24.000Z'),
      });

      expect(firstRow(await sut.select().from(attackTick)).intervalMs).toBeCloseTo(
        1606.425702811245,
        9,
      );
    });

    it('should reject a spell group outside the SpellGroup enum', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);

      const error = await rejectedDatabaseError(
        sut.execute(sql`
          INSERT INTO cast_event (wave_id, words, group_name, at)
          VALUES (${waveId}::bigint, 'exori dir san', 'necromancy', now())
        `),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
      expect(error.message).toMatch(/invalid input value for enum "SpellGroup"/);
    });

    it('should reject a yield kind outside the YieldKind enum', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);

      const error = await rejectedDatabaseError(
        sut.execute(sql`
          INSERT INTO yield_event (wave_id, kind, amount, at)
          VALUES (${waveId}::bigint, 'loot', 1, now())
        `),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
      expect(error.message).toMatch(/invalid input value for enum "YieldKind"/);
    });
  });

  describe('capture_member', () => {
    it('should reject a second row for the same member of one capture', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);
      const characterRow = firstRow(
        await sut
          .insert(character)
          .values({ gameId: 'any-game-id', name: 'Finório', vocation: 'paladin' })
          .returning({ id: character.id }),
      );

      const values = {
        captureId,
        memberId: 0,
        characterId: characterRow.id,
        resolvedBy: 'cast_vote' as const,
        voteCount: 1894,
      };
      await sut.insert(captureMember).values(values);

      const error = await rejectedDatabaseError(sut.insert(captureMember).values(values));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('capture_member_capture_member_key');
    });

    it('should cascade a capture delete through its members', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);
      const characterRow = firstRow(
        await sut
          .insert(character)
          .values({ gameId: 'any-game-id', name: 'Finório', vocation: 'paladin' })
          .returning({ id: character.id }),
      );
      await sut.insert(captureMember).values({
        captureId,
        memberId: 0,
        characterId: characterRow.id,
        resolvedBy: 'cast_vote',
        voteCount: 1894,
      });

      await sut.delete(capture).where(eq(capture.id, captureId));

      expect(await sut.select().from(captureMember)).toEqual([]);
    });
  });

  describe('combat_event', () => {
    it('should reject a kind outside the CombatEventKind enum', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);

      const error = await rejectedDatabaseError(
        sut.execute(sql`
          INSERT INTO combat_event (wave_id, kind, at)
          VALUES (${waveId}::bigint, 'lifeleech', now())
        `),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
      expect(error.message).toMatch(/invalid input value for enum "CombatEventKind"/);
    });

    it('should serve a per-wave query from the wave_id index rather than a sequential scan', async () => {
      const { sut } = await makeSut();
      const { captureId, waveId } = await seedCapture(sut);

      const otherWave = firstRow(
        await sut
          .insert(wave)
          .values({
            captureId,
            cycle: 1,
            waveNo: 9,
            startedAt: new Date('2026-01-01T00:02:00.000Z'),
          })
          .returning({ id: wave.id }),
      );

      // Enough rows that the planner prefers the index over a scan of the whole table.
      await sut.execute(sql`
        INSERT INTO combat_event (wave_id, kind, amount, at)
        SELECT CASE WHEN g % 100 = 0 THEN ${waveId}::bigint ELSE ${otherWave.id}::bigint END,
               'dealt', g, now()
        FROM generate_series(1, 20000) AS g
      `);
      await sut.execute(sql`ANALYZE combat_event`);

      const explained = await sut.execute<{ 'QUERY PLAN': string }>(
        sql`EXPLAIN SELECT * FROM combat_event WHERE wave_id = ${waveId}`,
      );
      const plan = explained.rows.map((row) => row['QUERY PLAN']).join('\n');

      expect(plan).toContain('combat_event_wave_idx');
      expect(plan).not.toContain('Seq Scan');
    });
  });
});
