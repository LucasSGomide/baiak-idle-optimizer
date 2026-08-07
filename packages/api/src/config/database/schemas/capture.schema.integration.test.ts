import { eq, sql } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../integration-test.setup';
import {
  attackTick,
  capture,
  captureMember,
  captureStat,
  castEvent,
  combatEvent,
  levelupEvent,
  wave,
  waveStat,
  yieldEvent,
} from './capture.schema';
import { character } from './character.schema';
import { missileAbility } from './missile-ability.schema';
import { seedGameSnapshotFactory } from './game-snapshot.schema.integration.mock';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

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

/** `wave_stat.character_id` is NOT NULL — a stat row always belongs to somebody. */
async function seedStatCharacter(db: Awaited<ReturnType<typeof makeSut>>['sut']) {
  const row = firstRow(
    await db
      .insert(character)
      .values({ gameId: 'any-game-id', name: 'Finório', vocation: 'paladin' })
      .returning({ id: character.id }),
  );

  return row.id;
}

describe('capture, wave and event schema', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('capture', () => {
    /**
     * The name is a **label, never an identity**: it is nullable, nothing backfills it, and no
     * unique constraint stops two runs from carrying the same one. The natural key stays the
     * sha256.
     */
    it('should default the name to null and let two captures share one', async () => {
      const { sut, mockCapture } = await makeSut();
      const { captureId, gameSnapshotId } = await seedCapture(sut);

      // The row `seedCapture` wrote never mentioned a name — the column reads null, as every row
      // predating the migration does.
      expect(
        firstRow(await sut.select().from(capture).where(eq(capture.id, captureId))).name,
      ).toBeNull();

      await sut.insert(capture).values({
        ...mockCapture,
        fileSha256: 'd'.repeat(64),
        name: 'respec A',
        gameSnapshotId,
      });
      await sut.insert(capture).values({
        ...mockCapture,
        fileSha256: 'e'.repeat(64),
        name: 'respec A',
        gameSnapshotId,
      });

      const named = (await sut.select().from(capture)).filter((row) => row.name === 'respec A');
      expect(named).toHaveLength(2);
    });

    /**
     * `hunt` is the only kind that existed before roadmap 50, so the column defaults to it and
     * every row written by the migration reads as one — a boss run is only ever the loader's
     * verdict about a file, never a backfill's guess.
     */
    it('should default the kind to hunt, as every row predating the migration reads', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);

      // `seedCapture` never mentions a kind, exactly like the rows the migration ran over.
      expect(firstRow(await sut.select().from(capture).where(eq(capture.id, captureId))).kind).toBe(
        'hunt',
      );
    });

    it('should reject a kind outside the CaptureKind enum', async () => {
      const { sut, mockCapture } = await makeSut();
      const { gameSnapshotId } = await seedCapture(sut);

      const error = await rejectedDatabaseError(
        sut.execute(sql`
          INSERT INTO ${capture} (file_sha256, file_path, kind, started_at, game_snapshot_id)
          VALUES ('f${sql.raw('f'.repeat(63))}', 'any.ndjson', 'raid', ${mockCapture.startedAt},
                  ${gameSnapshotId})
        `),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
    });

    /**
     * One Postgres type, shared by every column that stores a capture kind — the same `enumName`
     * gotcha #2 requires end to end, so Orval emits one `CaptureKind` rather than one per usage.
     */
    it('should store every capture kind column on the one CaptureKind type', async () => {
      const { sut } = await makeSut();

      const columns = await sut.execute(sql`
        SELECT c.table_name, c.udt_name
        FROM information_schema.columns c
        WHERE c.udt_name = 'CaptureKind'
      `);

      expect(columns.rows).toEqual([{ table_name: 'capture', udt_name: 'CaptureKind' }]);
    });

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

    /**
     * The 72 captures loaded before the recorder kept `fx.hit` have no per-mob id and never will —
     * the frames were dropped before storage. A row written without one has to stay writable.
     */
    it('should store a combat event with no foe instance id', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);

      await sut.insert(combatEvent).values({
        waveId,
        kind: 'dealt',
        foeName: 'Glooth Bandit',
        amount: 1200,
        at: new Date('2026-01-01T00:02:22.000Z'),
      });

      expect(await sut.select().from(combatEvent)).toEqual([
        expect.objectContaining({ foeInstanceId: null }),
      ]);
    });

    it('should keep two mobs behind one display name apart by their foe instance id', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);
      const row = {
        waveId,
        kind: 'dealt' as const,
        foeName: 'Glooth Bandit',
        at: new Date('2026-01-01T00:02:22.000Z'),
      };

      await sut.insert(combatEvent).values([
        { ...row, foeInstanceId: 336, amount: 247 },
        { ...row, foeInstanceId: 341, amount: 512 },
      ]);

      const rows = await sut.select().from(combatEvent);
      expect(new Set(rows.map((each) => each.foeInstanceId))).toEqual(new Set([336, 341]));
      expect(new Set(rows.map((each) => each.foeName))).toEqual(new Set(['Glooth Bandit']));
    });

    /**
     * Melee has no missile, so the knight's every hit lands here — and so does every row of the 72
     * captures recorded before the frames were kept. Unattributed is the normal state, not an edge.
     */
    it('should store a combat event with no source at all', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);

      await sut.insert(combatEvent).values({
        waveId,
        kind: 'dealt',
        amount: 76,
        at: new Date('2026-01-01T00:02:22.000Z'),
      });

      expect(await sut.select().from(combatEvent)).toEqual([
        expect.objectContaining({ sourceKind: null, abilityId: null }),
      ]);
    });

    it('should store an attributed combat event against the missile_ability row that named it', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);
      const ability = firstRow(
        await sut
          .insert(missileAbility)
          .values({
            missileId: 38,
            sourceKind: 'spell',
            ability: 'exori dir san',
            confidence: 'measured',
            evidence: 'n=32, median offset −3 ms',
          })
          .returning({ id: missileAbility.id }),
      );

      await sut.insert(combatEvent).values({
        waveId,
        kind: 'dealt',
        amount: 932,
        sourceKind: 'spell',
        abilityId: ability.id,
        at: new Date('2026-01-01T00:02:22.000Z'),
      });

      expect(await sut.select().from(combatEvent)).toEqual([
        expect.objectContaining({ sourceKind: 'spell', abilityId: ability.id }),
      ]);
    });

    /**
     * One Postgres type, shared by every column that stores a combat source — the same `enumName`
     * gotcha #2 requires end to end, so Orval emits one `CombatSourceKind` rather than one per use.
     */
    it('should store every combat source column on the one CombatSourceKind type', async () => {
      const { sut } = await makeSut();

      const columns = await sut.execute(sql`
        SELECT c.table_name, c.udt_name
        FROM information_schema.columns c
        WHERE c.udt_name = 'CombatSourceKind'
        ORDER BY c.table_name
      `);

      expect(columns.rows).toEqual([
        { table_name: 'combat_event', udt_name: 'CombatSourceKind' },
        { table_name: 'missile_ability', udt_name: 'CombatSourceKind' },
      ]);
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

  describe('wave_stat', () => {
    it('should reject a second row for the same wave, character and element', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);
      const characterId = await seedStatCharacter(sut);

      const values = { waveId, characterId, element: 'holy' as const, damage: 247 };
      await sut.insert(waveStat).values(values);

      const error = await rejectedDatabaseError(sut.insert(waveStat).values(values));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('wave_stat_wave_character_element_key');
    });

    /**
     * The non-elemental grain is the one that would duplicate silently: Postgres's default unique
     * semantics treat every NULL as distinct, so without `NULLS NOT DISTINCT` a character could
     * collect two `element IS NULL` rows and every healing sum would double.
     */
    it('should reject a second non-elemental row for the same wave and character', async () => {
      const { sut } = await makeSut();
      const { waveId } = await seedCapture(sut);
      const characterId = await seedStatCharacter(sut);

      const values = { waveId, characterId, element: null, healingDone: 498 };
      await sut.insert(waveStat).values(values);

      const error = await rejectedDatabaseError(sut.insert(waveStat).values(values));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('wave_stat_wave_character_element_key');
    });

    it('should cascade a capture delete through its waves to their stats', async () => {
      const { sut } = await makeSut();
      const { captureId, waveId } = await seedCapture(sut);
      const characterId = await seedStatCharacter(sut);
      await sut.insert(waveStat).values({ waveId, characterId, element: 'holy', damage: 247 });

      await sut.delete(capture).where(eq(capture.id, captureId));

      expect(await sut.select().from(waveStat)).toEqual([]);
    });

    it('should serve a boss/trash split from the wave index rather than a sequential scan', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);

      // Boss waves are 15.7% of all combat events; every analytic query filters on this pair, so
      // enough rows that the planner prefers the index over a scan.
      await sut.execute(sql`
        INSERT INTO wave (capture_id, cycle, wave_no, is_boss, started_at)
        SELECT ${captureId}::bigint, 2, g, g % 10 = 0, now()
        FROM generate_series(1, 5000) AS g
      `);
      await sut.execute(sql`ANALYZE wave`);

      const explained = await sut.execute<{ 'QUERY PLAN': string }>(
        sql`EXPLAIN SELECT * FROM wave WHERE capture_id = ${captureId} AND is_boss`,
      );
      const plan = explained.rows.map((row) => row['QUERY PLAN']).join('\n');

      expect(plan).toContain('wave_capture_boss_idx');
      expect(plan).not.toContain('Seq Scan');
    });
  });

  describe('capture_stat', () => {
    it('should reject a second row for the same capture, character, element and segment', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);
      const characterId = await seedStatCharacter(sut);

      const values = { captureId, characterId, element: 'holy' as const, segment: 'boss' as const };
      await sut.insert(captureStat).values(values);

      const error = await rejectedDatabaseError(sut.insert(captureStat).values(values));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('capture_stat_capture_character_element_segment_key');
    });

    /** The party row is all-null but for the segment, so it is the one that could duplicate. */
    it('should reject a second party row for the same capture and segment', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);

      const values = {
        captureId,
        characterId: null,
        element: null,
        segment: 'all' as const,
        xp: 1,
      };
      await sut.insert(captureStat).values(values);

      const error = await rejectedDatabaseError(sut.insert(captureStat).values(values));

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('capture_stat_capture_character_element_segment_key');
    });

    it('should reject a segment outside the CaptureSegment enum', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);

      const error = await rejectedDatabaseError(
        sut.execute(sql`
          INSERT INTO capture_stat (capture_id, segment)
          VALUES (${captureId}::bigint, 'bosses')
        `),
      );

      expect(error.code).toBe(PG_ERROR.INVALID_TEXT_REPRESENTATION);
      expect(error.message).toMatch(/invalid input value for enum "CaptureSegment"/);
    });

    it('should cascade a capture delete through its stats', async () => {
      const { sut } = await makeSut();
      const { captureId } = await seedCapture(sut);
      await sut.insert(captureStat).values({ captureId, segment: 'all', xp: 2280 });

      await sut.delete(capture).where(eq(capture.id, captureId));

      expect(await sut.select().from(captureStat)).toEqual([]);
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
