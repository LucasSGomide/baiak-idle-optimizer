import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';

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
} from '../../config/database/schemas/capture.schema';
import { character, characterSnapshot } from '../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../config/database/schemas/game-snapshot.schema.integration.mock';
import { hunt } from '../../config/database/schemas/hunt.schema';
import {
  MOCK_HUNT,
  seedHuntFactory,
} from '../../config/database/schemas/hunt.schema.integration.mock';
import { monster } from '../../config/database/schemas/monster.schema';
import { firstRow, IntegrationTestSetup } from '../../config/database/integration-test.setup';
import {
  Capture,
  type CapturePropsType,
  type CombatEntryType,
  type FxReadingsType,
  type PartyShapeType,
} from '../../domain/aggregate/capture.aggregate';
import { CombatEvent } from '../../domain/entity/combat-event.entity';
import { YieldKind } from '../../domain/entity/fx-event.entity';
import { Roster } from '../../domain/entity/roster.entity';
import { Wave } from '../../domain/entity/wave.entity';
import { CaptureKind } from '../../domain/value-object/capture-kind.enum';
import { CombatEventKind } from '../../domain/value-object/combat-event-kind.enum';
import { Element } from '../../domain/value-object/element.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleCaptureRepository } from './capture.drizzle.repository';

const START = new Date('2026-01-01T00:00:00.000Z');

/**
 * The party every capture below is attributed against. `save` resolves a vocation and a name onto a
 * `character` row itself, so a test that wants an event attributed seeds the matching character.
 */
const MOCK_PARTY: PartyShapeType = {
  vocations: new Set([Vocation.PALADIN, Vocation.DRUID]),
  names: new Set(['Finório', 'Nihilus']),
};

type AttributedOverridesType = {
  waveIndex?: number;
  vocation?: Vocation;
  kind?: CombatEventKind;
  foeName?: string;
  amount?: number | undefined;
  element?: Element | undefined;
  hp?: number;
  mana?: number;
  crit?: boolean;
  killed?: boolean;
  targetName?: string;
};

/**
 * An entry timestamped inside the wave it belongs to. The aggregate attributes by instant now, so
 * a test says "wave 1" by placing the event in wave 1's window rather than by passing an index.
 */
function attributed(overrides?: AttributedOverridesType): CombatEntryType {
  return {
    targetName: overrides?.targetName,
    event: CombatEvent.create({
      kind: overrides?.kind ?? CombatEventKind.DEALT,
      vocation: overrides?.vocation ?? Vocation.PALADIN,
      foeName: overrides?.foeName,
      foeInstanceId: undefined,
      sourceKind: undefined,
      abilityId: undefined,
      element: overrides !== undefined && 'element' in overrides ? overrides.element : Element.HOLY,
      amount: overrides?.amount ?? 247,
      hp: overrides?.hp,
      mana: overrides?.mana,
      crit: overrides?.crit ?? false,
      fatal: false,
      killed: overrides?.killed ?? false,
      at: instantInWave(overrides?.waveIndex ?? 0),
    }),
  };
}

/**
 * Five seconds into the wave at `index`. Every wave list below opens at `START` and runs in 10s
 * or 20s steps, so this lands strictly inside the intended window.
 */
function instantInWave(index: number): Date {
  return new Date(START.getTime() + index * 10_000 + 5_000);
}

type MakeSutPropsType = {
  overrides?: Partial<CapturePropsType>;
};

/** What a test wants attributed onto the aggregate before it is handed to `save`. */
type CaptureContentType = Partial<CapturePropsType> & {
  events?: CombatEntryType[];
  fx?: Partial<FxReadingsType>;
};

async function makeSut(props?: MakeSutPropsType) {
  const harness = await IntegrationTestSetup.getInstance();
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

  const buildCapture = (content?: CaptureContentType) => {
    const { events, fx, ...overrides } = content ?? {};

    const built = Capture.create({
      fileSha256: 'a'.repeat(64),
      kind: CaptureKind.HUNT,
      name: undefined,
      filePath: '/any-capture-root/aaaa.ndjson',
      userscriptVersion: '1.3.0',
      recorderFxDrop: undefined,
      huntGameKey: MOCK_HUNT.gameKey,
      huntName: undefined,
      startedAt: START,
      endedAt: new Date('2026-01-01T02:03:00.000Z'),
      waves: mockWaves,
      ...props?.overrides,
      ...overrides,
    });

    built.attribute(events ?? [], MOCK_PARTY);
    built.attributeFx({
      casts: [],
      attacks: [],
      yields: [],
      levelups: [],
      levelupLogs: [],
      ...fx,
    });

    return built;
  };

  return { sut, harness, db: harness.db, buildCapture, mockCapture: buildCapture() };
}

/**
 * `capture.game_snapshot_id` is NOT NULL, so a reference bundle must exist before any load. The
 * default hunt comes with it: `save` refuses a capture that resolves no hunt, so the world every
 * test starts from has to contain the one `buildCapture` names.
 */
async function seedGameSnapshot(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  const { seedSnapshotId } = await seedGameSnapshotFactory(db);
  await seedHuntFactory(db, seedSnapshotId);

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

function yielded(kind: YieldKind, amount: number, waveIndex: number) {
  return { kind, amount, at: instantInWave(waveIndex) };
}

/**
 * Loads a capture all the way through the write path, which is what materializes both rollups.
 * Characters are seeded first because `save` resolves vocations onto them inside its transaction.
 */
async function seedRolledUpCapture(content?: CaptureContentType) {
  const { sut, db, buildCapture } = await makeSut();
  await seedGameSnapshot(db);
  const paladinId = await seedCharacter(db);
  const druidId = await seedCharacter(db, { name: 'Nihilus', vocation: Vocation.DRUID });
  const saved = await sut.save(buildCapture({ waves: ROLLUP_WAVES, ...content }));

  return { sut, db, captureId: idOf(saved), paladinId, druidId, saved };
}

/**
 * `save()` and `reload()` return the aggregate, which carries the row's id only once it is stored.
 * Every test here saved first, so an absent id is a failure rather than a case to handle.
 */
function idOf(saved: Capture): number {
  if (saved.id === undefined) throw new Error('Capture came back from save without an id');

  return saved.id;
}

describe('DrizzleCaptureRepository', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('reload', () => {
    it('should return the re-derived aggregate, carrying the same row id', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const captureId = idOf(await sut.save(buildCapture()));

      const reloaded = await sut.reload(buildCapture());

      expect(reloaded?.id).toBe(captureId);
    });

    it('should return undefined when nothing carries that sha256', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      await expect(
        sut.reload(buildCapture({ fileSha256: 'f'.repeat(64) })),
      ).resolves.toBeUndefined();
    });
  });

  describe('save', () => {
    it('should return the same aggregate, now carrying the stored row id', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      const saved = await sut.save(mockCapture);

      expect(saved).toBe(mockCapture);
      expect(saved.id).toEqual(expect.any(Number));

      const row = firstRow(await db.select({ id: capture.id }).from(capture));
      expect(saved.id).toBe(row.id);
    });

    /**
     * A drop here means an event the aggregate attributed had no `character` row to hang off. The
     * parity suite asserts that never happens on a real capture, so it is a bug — and it used to
     * vanish without a trace, which is how it could stay one.
     */
    it('should warn rather than drop a combat event whose character does not resolve', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      // No `character` row at all, so every attributed event resolves to nobody.
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

      const saved = await sut.save(buildCapture({ events: [attributed()] }));

      expect(saved.combatEvents).toHaveLength(1);
      expect(await db.select().from(combatEvent)).toEqual([]);
      expect(warn).toHaveBeenCalledWith(
        'Combat events resolved to no wave or no character',
        expect.objectContaining({ droppedCount: 1, vocations: [Vocation.PALADIN] }),
      );
    });

    it('should persist the capture with one row per wave', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      const saved = await sut.save(mockCapture);
      const captureId = idOf(saved);
      const waveCount = saved.waves.length;

      expect(waveCount).toBe(2);

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow).toEqual(
        expect.objectContaining({
          fileSha256: 'a'.repeat(64),
          userscriptVersion: '1.3.0',
          // The aggregate's `undefined` becomes a null column — a capture older than the
          // declaration dropped nothing it knows of, which is not the same as dropping nothing.
          recorderFxDrop: null,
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
      await seedGameSnapshot(db);
      const huntRow = firstRow(
        await db.select({ id: hunt.id }).from(hunt).where(eq(hunt.gameKey, MOCK_HUNT.gameKey)),
      );

      const captureId = idOf(await sut.save(buildCapture({ huntGameKey: MOCK_HUNT.gameKey })));

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBe(huntRow.id);
    });

    /**
     * A window opened after the room was joined has no `joined` frame, so the only hunt it carries is
     * the display name its wave announcements printed.
     */
    it('should resolve the hunt display name onto its reference row when there is no game key', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const huntRow = firstRow(
        await db.select({ id: hunt.id }).from(hunt).where(eq(hunt.gameKey, MOCK_HUNT.gameKey)),
      );

      const captureId = idOf(
        await sut.save(buildCapture({ huntGameKey: undefined, huntName: MOCK_HUNT.name })),
      );

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBe(huntRow.id);
    });

    it('should fall back to the display name when the game key has no reference row', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const huntRow = firstRow(
        await db.select({ id: hunt.id }).from(hunt).where(eq(hunt.gameKey, MOCK_HUNT.gameKey)),
      );

      const captureId = idOf(
        await sut.save(
          buildCapture({ huntGameKey: 'not-a-seeded-hunt', huntName: MOCK_HUNT.name }),
        ),
      );

      const captureRow = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(captureRow.huntId).toBe(huntRow.id);
    });

    it('should reject a capture whose hunt resolves to no reference row rather than storing a null one', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      await expect(
        sut.save(buildCapture({ huntGameKey: 'not-a-seeded-hunt', huntName: 'Not A Seeded Hunt' })),
      ).rejects.toThrow(BadRequestException);

      await expect(db.select().from(capture)).resolves.toHaveLength(0);
    });

    /**
     * `hunt.name` is not uniquely constrained — only `game_key` is. Two rows sharing a name means the
     * capture would be attributed to whichever one the planner returned first.
     */
    it('should reject a capture whose hunt name matches two reference rows rather than picking one', async () => {
      const { sut, db, buildCapture } = await makeSut();
      const snapshotId = await seedGameSnapshot(db);
      await seedHuntFactory(db, snapshotId, { gameKey: 'glooth-cave-two', name: MOCK_HUNT.name });

      await expect(
        sut.save(buildCapture({ huntGameKey: undefined, huntName: MOCK_HUNT.name })),
      ).rejects.toThrow(BadRequestException);

      await expect(db.select().from(capture)).resolves.toHaveLength(0);
    });

    it('should leave no capture row behind when the wave insert fails mid-transaction', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      // Two waves with the same (cycle, wave_no) violate the unique constraint on the second row,
      // after the capture row has already been inserted inside the same transaction. They still
      // form a valid timeline — the aggregate rejects overlaps, so the clash has to be on the key
      // alone.
      const first = Wave.create({
        cycle: 1,
        waveNo: 1,
        isBoss: false,
        startedAt: START,
        endedAt: new Date('2026-01-01T00:00:14.000Z'),
      });
      const duplicateKey = Wave.create({
        cycle: 1,
        waveNo: 1,
        isBoss: false,
        startedAt: new Date('2026-01-01T00:00:14.000Z'),
        endedAt: undefined,
      });

      await expect(sut.save(buildCapture({ waves: [first, duplicateKey] }))).rejects.toThrow(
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

  describe('save — combat events', () => {
    it('should resolve a foe display name onto its monster row', async () => {
      const { sut, db, buildCapture } = await makeSut();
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
      await seedCharacter(db);

      await sut.save(
        buildCapture({
          events: [
            attributed({ foeName: 'Glooth Bandit' }),
            // The boss variant appends ` Boss` and has no monster row.
            attributed({ foeName: 'Glooth Bandit Boss' }),
          ],
        }),
      );

      const rows = await db.select().from(combatEvent).orderBy(asc(combatEvent.id));
      expect(rows).toHaveLength(2);
      expect(rows[0]).toEqual(
        expect.objectContaining({ foeName: 'Glooth Bandit', monsterId: monsterRow.id }),
      );
      expect(rows[1]).toEqual(
        expect.objectContaining({ foeName: 'Glooth Bandit Boss', monsterId: null }),
      );
    });

    it('should resolve the acting vocation onto its character row', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const paladinId = await seedCharacter(db);
      const druidId = await seedCharacter(db, { name: 'Nihilus', vocation: Vocation.DRUID });

      await sut.save(
        buildCapture({
          events: [
            attributed({ vocation: Vocation.PALADIN }),
            attributed({ vocation: Vocation.DRUID, targetName: 'Finório' }),
          ],
        }),
      );

      const rows = await db.select().from(combatEvent).orderBy(asc(combatEvent.id));
      expect(rows.map((row) => row.characterId)).toEqual([paladinId, druidId]);
      // The heal names its beneficiary, and the name resolves to the paladin's row.
      expect(rows[1]?.targetCharacterId).toBe(paladinId);
    });

    it('should leave the heal target null when the name matches no character', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);

      await sut.save(buildCapture({ events: [attributed({ targetName: 'Nobody' })] }));

      const row = firstRow(await db.select().from(combatEvent));
      expect(row.targetCharacterId).toBeNull();
    });

    it('should keep absent fields null rather than coercing them to zero', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);

      await sut.save(
        buildCapture({ events: [attributed({ kind: CombatEventKind.HEAL_SELF, amount: 349 })] }),
      );

      const row = firstRow(await db.select().from(combatEvent));
      expect(row).toEqual(
        expect.objectContaining({ amount: 349, hp: null, mana: null, foeName: null }),
      );
    });

    it('should leave no rows behind when one row in the batch is invalid', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);

      await expect(
        sut.save(
          buildCapture({
            events: [
              attributed(),
              // `amount` is an integer column; this overflows it mid-batch.
              attributed({ amount: 2_147_483_648 }),
            ],
          }),
        ),
      ).rejects.toThrow('Failed to persist capture');

      expect(await db.select().from(combatEvent)).toEqual([]);
      // Everything shares one transaction, so a mid-batch failure takes the whole write down.
      expect(await db.select().from(capture)).toEqual([]);
      expect(await db.select().from(wave)).toEqual([]);
      expect(await db.select().from(waveStat)).toEqual([]);
      expect(await db.select().from(captureStat)).toEqual([]);
    });

    it('should attach each event to the wave that was live at its instant', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);

      const captureId = idOf(
        await sut.save(buildCapture({ events: [attributed({ waveIndex: 1 })] })),
      );

      const waveRows = await db
        .select()
        .from(wave)
        .where(eq(wave.captureId, captureId))
        .orderBy(asc(wave.startedAt), asc(wave.id));
      const row = firstRow(await db.select().from(combatEvent));

      expect(row.waveId).toBe(waveRows[1]?.id);
    });

    it('should write nothing for a capture with no events', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);

      const saved = await sut.save(mockCapture);

      expect(saved.combatEvents).toEqual([]);
      expect(await db.select().from(combatEvent)).toEqual([]);
    });
  });

  /**
   * The rollup is materialized inside `save`'s transaction, so these assert on what `wave_stat`
   * holds once the events are written — never on a separate call.
   */
  describe('wave_stat rollup', () => {
    it('should write one row per wave, character and element, matching a count over the events', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);

      await sut.save(
        buildCapture({
          events: [
            attributed({ amount: 200, crit: true }),
            attributed({ amount: 47, killed: true }),
            attributed({ element: Element.PHYSICAL, amount: 100 }),
            // A second wave, so the grain is proven to split by wave and not only by element.
            attributed({ waveIndex: 1, amount: 300 }),
          ],
        }),
      );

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
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const paladinId = await seedCharacter(db);
      const druidId = await seedCharacter(db, { name: 'Nihilus', vocation: Vocation.DRUID });

      await sut.save(
        buildCapture({
          events: [
            attributed({ amount: 247 }),
            attributed({
              vocation: Vocation.DRUID,
              kind: CombatEventKind.HEAL_OTHER,
              element: undefined,
              amount: 498,
              targetName: 'Finório',
            }),
            attributed({
              kind: CombatEventKind.HEAL_SELF,
              element: undefined,
              amount: 349,
            }),
            attributed({
              vocation: Vocation.DRUID,
              kind: CombatEventKind.POTION,
              element: undefined,
              amount: 400,
              mana: 400,
            }),
          ],
        }),
      );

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
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);

      await sut.save(
        buildCapture({
          events: [
            attributed({
              kind: CombatEventKind.TAKEN,
              element: Element.PHYSICAL,
              amount: undefined,
              hp: 349,
              mana: 25,
            }),
            attributed({
              kind: CombatEventKind.TAKEN,
              element: Element.PHYSICAL,
              amount: undefined,
              hp: 120,
              mana: 0,
            }),
            attributed({
              kind: CombatEventKind.POTION,
              element: undefined,
              amount: 400,
              mana: 400,
            }),
          ],
        }),
      );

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
      const { db, captureId, paladinId } = await seedRolledUpCapture({
        events: [
          attributed({ waveIndex: 0, amount: 200 }),
          attributed({ waveIndex: 1, amount: 300, crit: true }),
          attributed({
            waveIndex: 0,
            kind: CombatEventKind.TAKEN,
            element: Element.PHYSICAL,
            amount: undefined,
            hp: 50,
          }),
        ],
      });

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
      const { db, captureId } = await seedRolledUpCapture({
        events: [
          attributed({ waveIndex: 0, amount: 200 }),
          attributed({ waveIndex: 1, amount: 300 }),
          attributed({
            waveIndex: 1,
            kind: CombatEventKind.HEAL_SELF,
            element: undefined,
            amount: 349,
          }),
        ],
      });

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
      const { db, captureId } = await seedRolledUpCapture({
        events: [attributed({ waveIndex: 0 })],
      });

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
      const { db, captureId } = await seedRolledUpCapture({
        events: [attributed({ waveIndex: 0 })],
        fx: {
          yields: [
            yielded(YieldKind.XP, 2280, 0),
            yielded(YieldKind.GOLD, 127, 1),
            yielded(YieldKind.XP, 500, 1),
          ],
        },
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
      const { db, captureId } = await seedRolledUpCapture({
        waves: ROLLUP_WAVES.filter((each) => !each.isBoss),
        events: [attributed({ waveIndex: 0, amount: 200 })],
        fx: { yields: [yielded(YieldKind.XP, 2280, 0)] },
      });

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

  describe('findBySha256', () => {
    it('should return the aggregate for an already-loaded file, waves and all', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      await sut.save(mockCapture);

      const found = await sut.findBySha256('a'.repeat(64));

      expect(found?.fileSha256).toBe('a'.repeat(64));
      expect(found?.startedAt).toEqual(START);
      expect(found?.userscriptVersion).toBe('1.3.0');
      expect(found?.waves.map((each) => [each.waveNo, each.isBoss])).toEqual([
        [9, false],
        [10, true],
      ]);
    });

    it('should carry the hunt game key and name back rather than the surrogate id it was stored under', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await sut.save(buildCapture({ huntGameKey: MOCK_HUNT.gameKey }));

      const found = await sut.findBySha256('a'.repeat(64));

      expect(found?.huntGameKey).toBe(MOCK_HUNT.gameKey);
      // Rebuilt from the joined row, so the name comes back even for a capture stored by key alone.
      expect(found?.huntName).toBe(MOCK_HUNT.name);
    });

    it('should return undefined for a file that has never been loaded', async () => {
      const { sut } = await makeSut();

      await expect(sut.findBySha256('b'.repeat(64))).resolves.toBeUndefined();
    });
  });

  describe('the aggregate as the whole API', () => {
    it('should expose save and findBySha256 only, with no method taking a captureId', () => {
      const methods = Object.getOwnPropertyNames(DrizzleCaptureRepository.prototype).filter(
        (name) => name !== 'constructor' && !name.startsWith('#'),
      );

      // The five surrogate-id row-writers are gone: a repository's whole API is the aggregate.
      expect(methods).toEqual(expect.arrayContaining(['save', 'findBySha256']));
      expect(methods).not.toContain('findIdBySha256');
      expect(methods).not.toContain('saveCombatEvents');
      expect(methods).not.toContain('saveMembers');
      expect(methods).not.toContain('linkSnapshots');
      expect(methods).not.toContain('saveFxEvents');
    });

    it('should persist the roster, snapshot links and fx tables in the same write', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const paladinId = await seedCharacter(db);

      const built = buildCapture({
        events: [attributed()],
        fx: { yields: [yielded(YieldKind.XP, 2280, 0)] },
      });
      built.assignRoster(
        Roster.resolve({
          casts: [{ memberId: 0, at: instantInWave(0) }],
          actions: [
            {
              vocation: Vocation.PALADIN,
              targetName: undefined,
              amount: 247,
              at: instantInWave(0),
            },
          ],
          heals: [],
          levelups: [],
          levelupLogs: [],
        }),
      );
      built.assignSnapshotLinks({
        startSnapshotId: null,
        endSnapshotId: null,
        isHeterogeneous: true,
        reason: null,
        heterogeneousAt: null,
      });

      const saved = await sut.save(built);

      expect(saved.roster?.members).toHaveLength(1);
      expect(saved.combatEvents).toHaveLength(1);
      expect(saved.yields).toHaveLength(1);

      const members = await db.select().from(captureMember);
      expect(members).toEqual([
        expect.objectContaining({ memberId: 0, characterId: paladinId, resolvedBy: 'cast_vote' }),
      ]);
      expect(await db.select().from(yieldEvent)).toHaveLength(1);

      const row = firstRow(
        await db
          .select()
          .from(capture)
          .where(eq(capture.id, idOf(saved))),
      );
      expect(row.isHeterogeneous).toBe(true);
    });

    it('should write nothing at all when the same sha256 is saved twice', async () => {
      const { sut, db, mockCapture, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      await seedCharacter(db);
      await sut.save(mockCapture);

      await expect(sut.save(buildCapture({ events: [attributed()] }))).rejects.toThrow(
        'Failed to persist capture',
      );

      expect(await db.select().from(capture)).toHaveLength(1);
      // The second attempt's events never landed — the unique sha256 stopped the whole write.
      expect(await db.select().from(combatEvent)).toEqual([]);
    });
  });

  describe('rename', () => {
    it('should set the name on the capture the sha256 names', async () => {
      const { sut, db, mockCapture } = await makeSut();
      await seedGameSnapshot(db);
      const captureId = idOf(await sut.save(mockCapture));

      await expect(sut.rename('a'.repeat(64), 'respec A')).resolves.toEqual({ id: captureId });

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.name).toBe('respec A');
    });

    it('should clear the name back to null', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const captureId = idOf(await sut.save(buildCapture({ name: 'respec A' })));

      await sut.rename('a'.repeat(64), null);

      const row = firstRow(await db.select().from(capture).where(eq(capture.id, captureId)));
      expect(row.name).toBeNull();
    });

    /** A name is a label, never an identity: nothing groups, dedupes or joins on it. */
    it('should let two captures carry the same name', async () => {
      const { sut, db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);

      await sut.save(buildCapture({ name: 'respec A' }));
      await sut.save(buildCapture({ name: 'respec A', fileSha256: 'b'.repeat(64) }));

      const rows = await db.select().from(capture);
      expect(rows.map((row) => row.name)).toEqual(['respec A', 'respec A']);
    });

    it('should throw for a sha256 no capture carries', async () => {
      const { sut, db } = await makeSut();
      await seedGameSnapshot(db);

      await expect(sut.rename('f'.repeat(64), 'respec A')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteBySha256', () => {
    /**
     * A full capture — every child table populated — so the cascades are proven on the shape a real
     * recording produces, not on a bare row.
     */
    async function seedWholeCapture(fileSha256 = 'a'.repeat(64)) {
      const { sut, db, buildCapture } = await makeSut();
      const paladinId = await seedCharacter(db, { name: `Finório-${fileSha256.slice(0, 4)}` });

      const built = buildCapture({
        fileSha256,
        waves: ROLLUP_WAVES,
        events: [attributed()],
        fx: {
          yields: [yielded(YieldKind.XP, 2280, 0)],
          casts: [
            {
              memberId: 0,
              words: 'exori con',
              cdMs: 2000,
              gcdMs: 1000,
              group: undefined,
              at: instantInWave(0),
            },
          ],
          attacks: [{ memberId: 0, intervalMs: 1200, at: instantInWave(0) }],
          levelups: [{ memberId: 0, at: instantInWave(1) }],
          levelupLogs: [{ level: 121, at: instantInWave(1) }],
        },
      });
      built.assignRoster(
        Roster.resolve({
          casts: [{ memberId: 0, at: instantInWave(0) }],
          actions: [
            {
              vocation: Vocation.PALADIN,
              targetName: undefined,
              amount: 247,
              at: instantInWave(0),
            },
          ],
          heals: [],
          levelups: [],
          levelupLogs: [],
        }),
      );

      const saved = await sut.save(built);

      return { sut, db, captureId: idOf(saved), paladinId, saved };
    }

    it('should take the capture, its waves, combat events, roster and rollups with it', async () => {
      const { db } = await makeSut();
      await seedGameSnapshot(db);
      const { sut, saved } = await seedWholeCapture();
      expect(saved.combatEvents).toHaveLength(1);

      await expect(sut.deleteBySha256('a'.repeat(64))).resolves.toEqual({ id: expect.any(Number) });

      expect(await db.select().from(capture)).toEqual([]);
      expect(await db.select().from(wave)).toEqual([]);
      expect(await db.select().from(combatEvent)).toEqual([]);
      expect(await db.select().from(captureMember)).toEqual([]);
      expect(await db.select().from(waveStat)).toEqual([]);
      expect(await db.select().from(captureStat)).toEqual([]);
    });

    it('should take the four fx tables with it', async () => {
      const { db } = await makeSut();
      await seedGameSnapshot(db);
      const { sut, saved } = await seedWholeCapture();
      expect(saved.casts).toHaveLength(1);
      expect(saved.attackTicks).toHaveLength(1);
      expect(saved.yields).toHaveLength(1);
      expect(saved.levelups).toHaveLength(1);

      await sut.deleteBySha256('a'.repeat(64));

      expect(await db.select().from(castEvent)).toEqual([]);
      expect(await db.select().from(attackTick)).toEqual([]);
      expect(await db.select().from(yieldEvent)).toEqual([]);
      expect(await db.select().from(levelupEvent)).toEqual([]);
    });

    /**
     * A snapshot records a build, not a run: it is deduplicated on `build_hash` and shared, and
     * other captures bracket against it. Deleting one with the capture that referenced it would
     * destroy history that outlives the capture — including the only record of a build.
     */
    it('should leave the character snapshots it referenced in place', async () => {
      const { db } = await makeSut();
      const gameSnapshotId = await seedGameSnapshot(db);
      const { sut, captureId } = await seedWholeCapture();
      const snapshotRow = firstRow(
        await db
          .insert(characterSnapshot)
          .values({
            characterId: firstRow(await db.select().from(character)).id,
            gameSnapshotId,
            capturedAt: START,
            lastSeenAt: START,
            level: 120,
            buildHash: 'only-this-capture-referenced-it',
          })
          .returning({ id: characterSnapshot.id }),
      );
      await db
        .update(capture)
        .set({ startSnapshotId: snapshotRow.id, endSnapshotId: snapshotRow.id })
        .where(eq(capture.id, captureId));

      await sut.deleteBySha256('a'.repeat(64));

      expect(await db.select().from(characterSnapshot)).toHaveLength(1);
    });

    it('should leave every other capture and its children untouched', async () => {
      const { db } = await makeSut();
      await seedGameSnapshot(db);
      await seedWholeCapture();
      const { sut, captureId: survivorId } = await seedWholeCapture('b'.repeat(64));

      await sut.deleteBySha256('a'.repeat(64));

      expect(await db.select().from(capture)).toEqual([
        expect.objectContaining({ id: survivorId, fileSha256: 'b'.repeat(64) }),
      ]);
      expect(await db.select().from(wave)).toHaveLength(ROLLUP_WAVES.length);
      expect(await db.select().from(combatEvent)).toHaveLength(1);
      expect(await db.select().from(yieldEvent)).toHaveLength(1);
    });

    it('should throw for a sha256 no capture carries', async () => {
      const { sut, db } = await makeSut();
      await seedGameSnapshot(db);

      await expect(sut.deleteBySha256('f'.repeat(64))).rejects.toThrow(NotFoundException);
    });

    /**
     * The sha256 constraint exists to stop an accidental double-load; a deliberate delete is the
     * operator saying otherwise, so the same file has to be loadable again afterwards.
     */
    it('should free the sha256, so the same file loads again as a new capture', async () => {
      const { db, buildCapture } = await makeSut();
      await seedGameSnapshot(db);
      const { sut } = await seedWholeCapture();

      await sut.deleteBySha256('a'.repeat(64));
      await expect(sut.findBySha256('a'.repeat(64))).resolves.toBeUndefined();

      const reloaded = await sut.save(buildCapture());
      expect(reloaded?.id).toEqual(expect.any(Number));
    });
  });
});
