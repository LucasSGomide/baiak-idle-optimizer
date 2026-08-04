import { eq, sql } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../../integration-test.setup';
import { capture, castEvent, wave } from '../../schemas/capture.schema';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import { spell } from '../../schemas/spell.schema';
import { loadReferenceSources } from '../reference-source.util';
import type { SeederContext } from '../static-data.seeder';
import { seedSpells } from './spells.seeder';

type Database = IntegrationTestSetup['db'];

/**
 * The incantations the two reference captures actually contain, with the group the game reported
 * on `fx.cd`. The capture files themselves are gitignored, so the ground truth they carry is
 * restated here as a fixture — the point of the check is that the derivation agrees with what the
 * game said, not that the file is present.
 */
const CAPTURED_CASTS: readonly (readonly [words: string, group: 'attack' | 'heal'])[] = [
  ['exori dir san', 'attack'],
  ['exevo mas san', 'attack'],
  ['exori con', 'attack'],
  ['exori gran con', 'attack'],
  ['utori san', 'attack'],
  ['adori mas flam', 'attack'],
  ['exura sio', 'heal'],
  ['exori flam', 'attack'],
  ['exori gran tera', 'attack'],
  ['exevo gran mas tera', 'attack'],
  ['exevo gran mas frigo', 'attack'],
];

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (sha256: string): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources, snapshotId: seedSnapshotId };
  };

  return { sut: seedSpells, harness, db: harness.db, sources, contextFor };
}

/** A wave to hang the fixture's cast events off — `cast_event.wave_id` is NOT NULL. */
async function seedCastEvents(db: Database): Promise<void> {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db, 'f'.repeat(64));
  const captureRow = firstRow(
    await db
      .insert(capture)
      .values({
        fileSha256: 'c'.repeat(64),
        filePath: 'measurements/2026-01-01-rotation.ndjson',
        userscriptVersion: '1.3.0',
        startedAt: new Date('2026-01-01T00:00:00.000Z'),
        endedAt: new Date('2026-01-01T02:03:00.000Z'),
        gameSnapshotId: seedSnapshotId,
      })
      .returning({ id: capture.id }),
  );
  const waveRow = firstRow(
    await db
      .insert(wave)
      .values({
        captureId: captureRow.id,
        cycle: 1,
        waveNo: 1,
        isBoss: false,
        startedAt: new Date('2026-01-01T00:02:20.000Z'),
        endedAt: new Date('2026-01-01T00:02:34.000Z'),
      })
      .returning({ id: wave.id }),
  );

  await db.insert(castEvent).values(
    CAPTURED_CASTS.map(([words, groupName], index) => ({
      waveId: waveRow.id,
      words,
      cdMs: 2_000,
      gcdMs: groupName === 'heal' ? 1_000 : 2_000,
      groupName,
      at: new Date(Date.UTC(2026, 0, 1, 0, 2, 20 + index)),
    })),
  );
}

describe('seedSpells', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert one row per spell in the source', async () => {
    const { sut, db, sources, contextFor } = await makeSut();

    await sut(await contextFor('a'.repeat(64)));

    const rows = await db.select().from(spell);

    expect(rows).toHaveLength(107);
    expect(rows).toHaveLength(sources.spells.spells.length);
  });

  it('should map a source row onto its columns, deriving element and group', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const row = firstRow(await db.select().from(spell).where(eq(spell.words, 'exura sio')));

    expect(row).toMatchObject({
      name: 'Heal Friend',
      vocs: ['druid'],
      element: 'healing',
      level: 18,
      manaCost: 120,
      cooldownMs: 1_000,
      groupName: 'heal',
      groupCooldownMs: 1_000,
      goldCost: null,
    });
  });

  it('should price the runes and leave every learned spell null', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const rows = await db.select().from(spell);
    const rune = firstRow(rows.filter((row) => row.words === 'adori mas flam'));

    expect(rune.goldCost).toBe(64);
    expect(rows.filter((row) => row.goldCost !== null)).toHaveLength(16);
  });

  it('should stay at 107 rows on a re-run, advancing only last_seen_snapshot_id', async () => {
    const { sut, db, contextFor } = await makeSut();
    const first = await contextFor('a'.repeat(64));
    await sut(first);
    const second = await contextFor('b'.repeat(64));

    await sut(second);

    const rows = await db.select().from(spell);
    const row = firstRow(rows.filter((entry) => entry.words === 'exori dir san'));

    expect(rows).toHaveLength(107);
    expect(row.firstSeenSnapshotId).toBe(first.snapshotId);
    expect(row.lastSeenSnapshotId).toBe(second.snapshotId);
  });

  describe('the cast_event join', () => {
    it('should resolve every captured incantation to exactly one spell, unnormalised', async () => {
      const { sut, db, contextFor } = await makeSut();
      await sut(await contextFor('a'.repeat(64)));
      await seedCastEvents(db);

      const rows = await db
        .select({ words: castEvent.words, matches: sql<number>`count(${spell.id})::int` })
        .from(castEvent)
        .leftJoin(spell, eq(spell.words, castEvent.words))
        .groupBy(castEvent.words);

      expect(rows).toHaveLength(CAPTURED_CASTS.length);
      expect(rows.filter((row) => row.matches !== 1)).toEqual([]);
    });

    it('should derive the group the game itself reported on every joined row', async () => {
      const { sut, db, contextFor } = await makeSut();
      await sut(await contextFor('a'.repeat(64)));
      await seedCastEvents(db);

      const rows = await db
        .select({
          words: castEvent.words,
          captured: castEvent.groupName,
          derived: spell.groupName,
          capturedGcdMs: castEvent.gcdMs,
          derivedGcdMs: spell.groupCooldownMs,
        })
        .from(castEvent)
        .innerJoin(spell, eq(spell.words, castEvent.words));

      expect(rows.filter((row) => row.captured !== row.derived)).toEqual([]);
      expect(rows.filter((row) => row.capturedGcdMs !== row.derivedGcdMs)).toEqual([]);
    });
  });

  describe('the migration', () => {
    it('should reject a second spell with the same words', async () => {
      const { sut, db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));
      await sut(context);

      const error = await rejectedDatabaseError(
        db.insert(spell).values({
          words: 'exori dir san',
          name: 'A duplicate',
          vocs: ['paladin'],
          element: 'holy',
          level: 100,
          manaCost: 200,
          cooldownMs: 6_000,
          groupCooldownMs: 2_000,
          groupName: 'attack',
          firstSeenSnapshotId: context.snapshotId,
          lastSeenSnapshotId: context.snapshotId,
        }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('spell_words_key');
    });

    it('should reject a null words', async () => {
      const { db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));

      const error = await rejectedDatabaseError(
        db.execute(sql`
          INSERT INTO spell (words, name, vocs, element, level, mana_cost, cooldown_ms,
                             group_cooldown_ms, group_name, first_seen_snapshot_id,
                             last_seen_snapshot_id)
          VALUES (NULL, 'A nameless spell', ARRAY['paladin']::"Vocation"[], 'holy', 1, 1, 1, 1,
                  'attack', ${context.snapshotId}::bigint, ${context.snapshotId}::bigint)
        `),
      );

      expect(error.code).toBe(PG_ERROR.NOT_NULL_VIOLATION);
    });

    it('should reject a group_name outside the SpellGroup enum', async () => {
      const { db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));

      const error = await rejectedDatabaseError(
        db.execute(sql`
          INSERT INTO spell (words, name, vocs, element, level, mana_cost, cooldown_ms,
                             group_cooldown_ms, group_name, first_seen_snapshot_id,
                             last_seen_snapshot_id)
          VALUES ('exori necro', 'Necromancy', ARRAY['paladin']::"Vocation"[], 'holy', 1, 1, 1, 1,
                  'necromancy', ${context.snapshotId}::bigint, ${context.snapshotId}::bigint)
        `),
      );

      expect(error.message).toMatch(/invalid input value for enum "SpellGroup"/);
    });

    it('should accept a nullable gold_cost', async () => {
      const { sut, db, contextFor } = await makeSut();
      await sut(await contextFor('a'.repeat(64)));

      const learned = firstRow(await db.select().from(spell).where(eq(spell.words, 'exura')));

      expect(learned.goldCost).toBeNull();
    });
  });
});
