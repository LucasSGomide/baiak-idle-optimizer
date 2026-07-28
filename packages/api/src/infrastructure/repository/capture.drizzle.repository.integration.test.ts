import { asc, eq, inArray } from 'drizzle-orm';

import {
  capture,
  captureStat,
  combatEvent,
  wave,
  waveStat,
} from '../../config/database/schemas/capture.schema';
import { character } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { hunt } from '../../config/database/schemas/hunt.schema';
import { monster } from '../../config/database/schemas/monster.schema';
import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import { Capture, type CapturePropsType } from '../../domain/aggregate/capture.aggregate';
import { CombatEvent } from '../../domain/entity/combat-event.entity';
import { YieldEvent, YieldKind } from '../../domain/entity/fx-event.entity';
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
  amount?: number | undefined;
  element?: Element | undefined;
  hp?: number;
  mana?: number;
  crit?: boolean;
  killed?: boolean;
  targetCharacterId?: number;
};

function attributed(overrides: AttributedOverridesType): AttributedCombatEventType {
  return {
    waveIndex: overrides.waveIndex ?? 0,
    characterId: overrides.characterId,
    targetCharacterId: overrides.targetCharacterId,
    event: CombatEvent.create({
      kind: overrides.kind ?? CombatEventKind.DEALT,
      vocation: Vocation.PALADIN,
      foeName: overrides.foeName,
      element: 'element' in overrides ? overrides.element : Element.HOLY,
      amount: overrides.amount ?? 247,
      hp: overrides.hp,
      mana: overrides.mana,
      crit: overrides.crit ?? false,
      fatal: false,
      killed: overrides.killed ?? false,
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
async function seedCharacter(
  db: Awaited<ReturnType<typeof makeSut>>['db'],
  props?: { name?: string; vocation?: Vocation },
) {
  const name = props?.name ?? 'Finório';
  const row = firstRow(
    await db
      .insert(character)
      .values({
        gameId: `any-game-id-${name}`,
        name,
        vocation: props?.vocation ?? Vocation.PALADIN,
      })
      .returning({ id: character.id }),
  );

  return row.id;
}

/**
 * Three waves whose spans are known and distinct — trash 10s, boss 20s, and a final trash wave the
 * recording cut off. That last one is what proves `duration_ms` is a sum of wave spans rather than
 * capture wall-clock: it has no end, and the capture's own window is far longer than 30s.
 */
const ROLLUP_WAVES = [
  Wave.create({
    cycle: 1,
    waveNo: 9,
    isBoss: false,
    startedAt: START,
    endedAt: new Date('2026-01-01T00:00:10.000Z'),
  }),
  Wave.create({
    cycle: 1,
    waveNo: 10,
    isBoss: true,
    startedAt: new Date('2026-01-01T00:00:10.000Z'),
    endedAt: new Date('2026-01-01T00:00:30.000Z'),
  }),
  Wave.create({
    cycle: 2,
    waveNo: 1,
    isBoss: false,
    startedAt: new Date('2026-01-01T00:00:30.000Z'),
    endedAt: undefined,
  }),
];

const NO_YIELDS = { casts: [], attackTicks: [], yields: [], levelups: [] };

function yielded(kind: YieldKind, amount: number, waveIndex: number) {
  return {
    event: YieldEvent.create({ kind, amount, at: new Date('2026-01-01T00:00:05.000Z') }),
    waveIndex,
  };
}

/** Loads a capture all the way through the write path, which is what materializes both rollups. */
async function seedRolledUpCapture(props?: { waves?: Wave[] }) {
  const { sut, db, buildCapture } = await makeSut();
  await seedGameSnapshot(db);
  const paladinId = await seedCharacter(db);
  const { captureId } = await sut.save(buildCapture({ waves: props?.waves ?? ROLLUP_WAVES }));

  return { sut, db, captureId, paladinId };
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
      // The rollup shares the write's transaction, so a mid-batch failure takes it down too.
      expect(await db.select().from(waveStat)).toEqual([]);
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

  /**
   * The rollup is materialized inside `saveCombatEvents`' transaction, so these assert on what
   * `wave_stat` holds once the events are written — never on a separate call.
   */
  describe('wave_stat rollup', () => {
    it('should write one row per wave, character and element, matching a count over the events', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const paladinId = await seedCharacter(db);
      const { captureId } = await sut.save(mockCapture);

      await sut.saveCombatEvents(captureId, [
        attributed({ characterId: paladinId, amount: 200, crit: true }),
        attributed({ characterId: paladinId, amount: 47, killed: true }),
        attributed({ characterId: paladinId, element: Element.PHYSICAL, amount: 100 }),
        // A second wave, so the grain is proven to split by wave and not only by element.
        attributed({ characterId: paladinId, waveIndex: 1, amount: 300 }),
      ]);

      const rows = await db.select().from(waveStat).orderBy(asc(waveStat.id));
      const waveIds = [...new Set(rows.map((row) => row.waveId))];

      expect(rows).toHaveLength(3);
      expect(waveIds).toHaveLength(2);
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ element: 'holy', damage: 247, hits: 2, crits: 1, kills: 1 }),
          expect.objectContaining({
            element: 'physical',
            damage: 100,
            hits: 1,
            crits: 0,
            kills: 0,
          }),
          expect.objectContaining({ element: 'holy', damage: 300, hits: 1 }),
        ]),
      );
    });

    it('should land healing and restored mana only on the non-elemental row', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const paladinId = await seedCharacter(db);
      const druidId = await seedCharacter(db, { name: 'Nihilus', vocation: Vocation.DRUID });
      const { captureId } = await sut.save(mockCapture);

      await sut.saveCombatEvents(captureId, [
        attributed({ characterId: paladinId, amount: 247 }),
        attributed({
          characterId: druidId,
          kind: CombatEventKind.HEAL_OTHER,
          element: undefined,
          amount: 498,
          targetCharacterId: paladinId,
        }),
        attributed({
          characterId: paladinId,
          kind: CombatEventKind.HEAL_SELF,
          element: undefined,
          amount: 349,
        }),
        attributed({
          characterId: druidId,
          kind: CombatEventKind.POTION,
          element: undefined,
          amount: 400,
          mana: 400,
        }),
      ]);

      const rows = await db.select().from(waveStat);
      const nonElemental = rows.filter((row) => row.element === null);
      const elemental = rows.filter((row) => row.element !== null);

      // The healer's own row carries what it did; the paladin's carries what it received.
      expect(nonElemental).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            characterId: druidId,
            healingDone: 498,
            healingReceived: 0,
            manaRestored: 400,
          }),
          expect.objectContaining({
            characterId: paladinId,
            healingDone: 349,
            healingReceived: 498,
            manaRestored: 0,
          }),
        ]),
      );
      // Every elemental measure is zero on the non-elemental rows, and vice versa — which is what
      // makes `SUM(col)` over a character's rows correct without a per-measure filter.
      expect(nonElemental.every((row) => row.damage === 0 && row.hits === 0)).toBe(true);
      expect(elemental.every((row) => row.healingDone === 0 && row.manaRestored === 0)).toBe(true);
    });

    it('should sum damage taken and drained mana from taken, never from a mana potion', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const paladinId = await seedCharacter(db);
      const { captureId } = await sut.save(mockCapture);

      await sut.saveCombatEvents(captureId, [
        attributed({
          characterId: paladinId,
          kind: CombatEventKind.TAKEN,
          element: Element.PHYSICAL,
          amount: undefined,
          hp: 349,
          mana: 25,
        }),
        attributed({
          characterId: paladinId,
          kind: CombatEventKind.TAKEN,
          element: Element.PHYSICAL,
          amount: undefined,
          hp: 120,
          mana: 0,
        }),
        attributed({
          characterId: paladinId,
          kind: CombatEventKind.POTION,
          element: undefined,
          amount: 400,
          mana: 400,
        }),
      ]);

      const rows = await db.select().from(waveStat);
      const physical = rows.find((row) => row.element === 'physical');
      const nonElemental = rows.find((row) => row.element === null);

      expect(physical).toEqual(
        expect.objectContaining({ damageTaken: 469, manaDrained: 25, manaRestored: 0 }),
      );
      // A potion restores; it never drains. The two columns exist because `mana` means both.
      expect(nonElemental).toEqual(
        expect.objectContaining({ manaRestored: 400, manaDrained: 0, damageTaken: 0 }),
      );
    });
  });

  /**
   * `capture_stat` is materialized inside `saveFxEvents`' transaction — the load's last write, and
   * the first point where the `yield_event` rows its xp and gold come from exist.
   */
  describe('capture_stat rollup', () => {
    it('should sum boss and trash to exactly the all segment for every measure', async () => {
      const { sut, db, captureId, paladinId } = await seedRolledUpCapture();

      await sut.saveCombatEvents(captureId, [
        attributed({ characterId: paladinId, waveIndex: 0, amount: 200 }),
        attributed({ characterId: paladinId, waveIndex: 1, amount: 300, crit: true }),
        attributed({
          characterId: paladinId,
          waveIndex: 0,
          kind: CombatEventKind.TAKEN,
          element: Element.PHYSICAL,
          amount: undefined,
          hp: 50,
        }),
      ]);
      await sut.saveFxEvents(captureId, NO_YIELDS);

      const rows = await db.select().from(captureStat).where(eq(captureStat.captureId, captureId));
      const at = (segment: string, element: string | null) =>
        rows.find(
          (row) =>
            row.segment === segment && row.element === element && row.characterId === paladinId,
        );

      expect(at('trash', 'holy')).toEqual(expect.objectContaining({ damage: 200, hits: 1 }));
      expect(at('boss', 'holy')).toEqual(
        expect.objectContaining({ damage: 300, hits: 1, crits: 1 }),
      );
      expect(at('all', 'holy')).toEqual(
        expect.objectContaining({ damage: 500, hits: 2, crits: 1 }),
      );
      expect(at('trash', 'physical')).toEqual(expect.objectContaining({ damageTaken: 50 }));
      expect(at('boss', 'physical')).toEqual(expect.objectContaining({ damageTaken: 0 }));
      expect(at('all', 'physical')).toEqual(expect.objectContaining({ damageTaken: 50 }));
    });

    it('should equal the wave_stat sums it was rolled up from', async () => {
      const { sut, db, captureId, paladinId } = await seedRolledUpCapture();

      await sut.saveCombatEvents(captureId, [
        attributed({ characterId: paladinId, waveIndex: 0, amount: 200 }),
        attributed({ characterId: paladinId, waveIndex: 1, amount: 300 }),
        attributed({
          characterId: paladinId,
          waveIndex: 1,
          kind: CombatEventKind.HEAL_SELF,
          element: undefined,
          amount: 349,
        }),
      ]);
      await sut.saveFxEvents(captureId, NO_YIELDS);

      const waveIds = (
        await db.select({ id: wave.id }).from(wave).where(eq(wave.captureId, captureId))
      ).map((row) => row.id);
      const waveRows = await db.select().from(waveStat).where(inArray(waveStat.waveId, waveIds));
      const allRows = (
        await db.select().from(captureStat).where(eq(captureStat.captureId, captureId))
      ).filter((row) => row.segment === 'all' && row.characterId !== null);

      const sum = <T extends { element: string | null }>(rows: T[], pick: (row: T) => number) =>
        rows.reduce<Record<string, number>>((totals, row) => {
          const key = row.element ?? 'none';
          return { ...totals, [key]: (totals[key] ?? 0) + pick(row) };
        }, {});

      // Column for column, per element — the whole point of rolling up from `wave_stat` and never
      // from `combat_event` is that the two tables cannot disagree.
      expect(sum(allRows, (row) => row.damage)).toEqual(sum(waveRows, (row) => row.damage));
      expect(sum(allRows, (row) => row.hits)).toEqual(sum(waveRows, (row) => row.hits));
      expect(sum(allRows, (row) => row.healingDone)).toEqual(
        sum(waveRows, (row) => row.healingDone),
      );
    });

    it('should sum wave spans for duration, skipping a wave the recording cut off', async () => {
      const { sut, db, captureId, paladinId } = await seedRolledUpCapture();

      await sut.saveCombatEvents(captureId, [attributed({ characterId: paladinId, waveIndex: 0 })]);
      await sut.saveFxEvents(captureId, NO_YIELDS);

      const party = (
        await db.select().from(captureStat).where(eq(captureStat.captureId, captureId))
      ).filter((row) => row.characterId === null);
      const durationOf = (segment: string) =>
        party.find((row) => row.segment === segment)?.durationMs;

      expect(durationOf('trash')).toBe(10_000);
      expect(durationOf('boss')).toBe(20_000);
      // 30s of waves inside a capture whose own window is over two hours — idle time is not
      // hunting time, and counting it would deflate every per-hour rate.
      expect(durationOf('all')).toBe(30_000);
    });

    it('should keep xp and gold on the party row and split them across the segments', async () => {
      const { sut, db, captureId, paladinId } = await seedRolledUpCapture();

      await sut.saveCombatEvents(captureId, [attributed({ characterId: paladinId, waveIndex: 0 })]);
      await sut.saveFxEvents(captureId, {
        ...NO_YIELDS,
        yields: [
          yielded(YieldKind.XP, 2280, 0),
          yielded(YieldKind.GOLD, 127, 1),
          yielded(YieldKind.XP, 500, 1),
        ],
      });

      const rows = await db.select().from(captureStat).where(eq(captureStat.captureId, captureId));
      const party = rows.filter((row) => row.characterId === null);
      const characters = rows.filter((row) => row.characterId !== null);
      const partyAt = (segment: string) => party.find((row) => row.segment === segment);

      expect(partyAt('trash')).toEqual(expect.objectContaining({ xp: 2280, gold: 0 }));
      expect(partyAt('boss')).toEqual(expect.objectContaining({ xp: 500, gold: 127 }));
      expect(partyAt('all')).toEqual(expect.objectContaining({ xp: 2780, gold: 127 }));
      // `fx.xp`/`fx.gold` carry no member, so a yield is never divided across the roster.
      expect(characters.every((row) => row.xp === 0 && row.gold === 0)).toBe(true);
      expect(party.every((row) => row.element === null)).toBe(true);
    });

    it('should still write zeroed boss rows for a capture with no boss wave', async () => {
      const trashOnly = ROLLUP_WAVES.filter((each) => !each.isBoss);
      const { sut, db, captureId, paladinId } = await seedRolledUpCapture({ waves: trashOnly });

      await sut.saveCombatEvents(captureId, [
        attributed({ characterId: paladinId, waveIndex: 0, amount: 200 }),
      ]);
      await sut.saveFxEvents(captureId, { ...NO_YIELDS, yields: [yielded(YieldKind.XP, 2280, 0)] });

      const boss = (
        await db.select().from(captureStat).where(eq(captureStat.captureId, captureId))
      ).filter((row) => row.segment === 'boss');

      // Rows, not absence — the report screen renders an empty column instead of branching.
      expect(boss.length).toBeGreaterThan(0);
      expect(
        boss.every(
          (row) => row.damage === 0 && row.hits === 0 && row.durationMs === 0 && row.xp === 0,
        ),
      ).toBe(true);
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
