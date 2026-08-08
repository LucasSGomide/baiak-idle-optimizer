import { NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import {
  character,
  characterSnapshot,
  snapshotEquipment,
  snapshotEquipmentAttr,
  snapshotImbuement,
  snapshotStat,
  snapshotTalent,
} from '../../config/database/schemas/character.schema';
import { imbuement } from '../../config/database/schemas/imbuement.schema';
import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../../config/database/integration-test.setup';
import {
  mockCharacterSnapshotAggregateFactory,
  mockFlattenedCharacterSnapshotFactory,
} from '../../domain/aggregate/character-snapshot.aggregate.mock';
import { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import { ImbuementTier } from '../../domain/value-object/imbuement-tier.enum';
import { Tier } from '../../domain/value-object/tier.enum';
import { DrizzleCharacterSnapshotRepository } from './character-snapshot.drizzle.repository';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  const sut = new DrizzleCharacterSnapshotRepository(harness.db);

  return { sut, harness, db: harness.db };
}

describe('DrizzleCharacterSnapshotRepository', () => {
  // The reference catalog is seeded once — tests only write snapshot-owned tables, so cleaning
  // `character` (which cascades to every snapshot child) between tests keeps them independent
  // without paying the full seed per test. The catalog itself must survive: imbuements are seeded
  // reference rows now, not per-test leftovers.
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 120_000);

  afterEach(async () => {
    const { db } = await makeSut();
    await db.delete(character);
  });

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('save', () => {
    it('should write the character, snapshot, talent, equipment, attribute and imbuement rows in one transaction', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();

      const result = await sut.save(mockCharacterSnapshot);

      expect(result.deduplicated).toBe(false);

      const characterRow = firstRow(await db.select().from(character));
      expect(characterRow.gameId).toBe('any-game-id');
      expect(characterRow.vocation).toBe('paladin');

      const snapshotRow = firstRow(await db.select().from(characterSnapshot));
      expect(result.deduplicated).toBe(false);
      expect(snapshotRow.level).toBe(120);
      expect(snapshotRow.buildHash).toBe(mockCharacterSnapshot.buildHash);

      expect(await db.select().from(snapshotTalent)).toHaveLength(2);
      expect(await db.select().from(snapshotEquipment)).toHaveLength(2);
      expect(await db.select().from(snapshotEquipmentAttr)).toHaveLength(2);
      expect(await db.select().from(snapshotImbuement)).toHaveLength(2);
    });

    it('should leave no partial rows when a reference row is unknown', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        talents: [{ nodeGameKey: 'not-a-real-node', rank: 3 }],
      });

      await expect(sut.save(mockCharacterSnapshot)).rejects.toThrow(NotFoundException);

      expect(await db.select().from(character)).toHaveLength(0);
      expect(await db.select().from(characterSnapshot)).toHaveLength(0);
    });

    it('should dedupe an unchanged build, refreshing volatile and imbuement time remaining', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot: first } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: second } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-02T00:00:00.000Z'),
        volatile: { exp: 2_000_000, gold: 5, stamina: 100 },
        equipment: [...first.equipment].map((piece) => ({
          ...piece,
          attributes: [...piece.attributes],
          imbuements: piece.imbuements.map((applied) => ({
            ...applied,
            msRemaining: 1_000_000,
          })),
        })),
      });

      const firstResult = await sut.save(first);
      const secondResult = await sut.save(second);

      // Same build hash, so the second save took the dedupe path and inserted nothing.
      expect(firstResult.deduplicated).toBe(false);
      expect(secondResult.deduplicated).toBe(true);
      expect(secondResult.buildHash).toBe(firstResult.buildHash);

      const snapshotRows = await db.select().from(characterSnapshot);
      expect(snapshotRows).toHaveLength(1);
      expect(firstRow(snapshotRows).volatile).toEqual({ exp: 2_000_000, gold: 5, stamina: 100 });

      // Roadmap 54: `captured_at` is when this build was *first* seen and must not move — capture
      // links were resolved against it and then frozen. `last_seen_at` is what absorbs the refresh.
      expect(firstRow(snapshotRows).capturedAt).toEqual(new Date('2026-01-01T00:00:00.000Z'));
      expect(firstRow(snapshotRows).lastSeenAt).toEqual(new Date('2026-01-02T00:00:00.000Z'));

      const imbuementRows = await db.select().from(snapshotImbuement);
      expect(imbuementRows).toHaveLength(2);
      for (const row of imbuementRows) {
        expect(row.msRemaining).toBe(1_000_000);
      }
    });

    it('should stamp a new build with the same instant on both timestamps', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot: first } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: respecced } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-02T00:00:00.000Z'),
        talents: [
          { nodeGameKey: 'p_might', rank: 9 },
          { nodeGameKey: 'p_aim', rank: 6 },
        ],
      });

      await sut.save(first);
      await sut.save(respecced);

      const rows = await db.select().from(characterSnapshot).orderBy(characterSnapshot.id);
      const inserted = rows[1];
      // A brand-new row has been seen exactly once, so far.
      expect(inserted?.capturedAt).toEqual(new Date('2026-01-02T00:00:00.000Z'));
      expect(inserted?.lastSeenAt).toEqual(new Date('2026-01-02T00:00:00.000Z'));
    });

    it('should still dedupe against the newest build after an earlier one was refreshed', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot: original } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: respecced } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-02T00:00:00.000Z'),
        talents: [
          { nodeGameKey: 'p_might', rank: 9 },
          { nodeGameKey: 'p_aim', rank: 6 },
        ],
      });
      const { mockCharacterSnapshot: respeccedAgain } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-03T00:00:00.000Z'),
        talents: [
          { nodeGameKey: 'p_might', rank: 9 },
          { nodeGameKey: 'p_aim', rank: 6 },
        ],
      });

      await sut.save(original);
      await sut.save(respecced);
      // The refresh lands on the *newer* row, dragging its `last_seen_at` past nothing — but
      // `latestSnapshot` still orders on the frozen `captured_at`, so this is the case that proves
      // first-seen order and last-seen order agree on which build is newest.
      const third = await sut.save(respeccedAgain);

      expect(third.deduplicated).toBe(true);

      const rows = await db.select().from(characterSnapshot).orderBy(characterSnapshot.id);
      expect(rows).toHaveLength(2);
      expect(rows[1]?.capturedAt).toEqual(new Date('2026-01-02T00:00:00.000Z'));
      expect(rows[1]?.lastSeenAt).toEqual(new Date('2026-01-03T00:00:00.000Z'));
      // The older build was never touched by the refresh.
      expect(rows[0]?.lastSeenAt).toEqual(new Date('2026-01-01T00:00:00.000Z'));
    });

    it('should insert a second snapshot when a talent rank changes, retaining both', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot: first } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: respecced } = mockCharacterSnapshotAggregateFactory({
        capturedAt: new Date('2026-01-02T00:00:00.000Z'),
        talents: [
          { nodeGameKey: 'p_might', rank: 9 },
          { nodeGameKey: 'p_aim', rank: 6 },
        ],
      });

      const firstResult = await sut.save(first);
      const secondResult = await sut.save(respecced);

      expect(firstResult.deduplicated).toBe(false);
      expect(secondResult.deduplicated).toBe(false);
      expect(await db.select().from(characterSnapshot)).toHaveLength(2);
      expect(await db.select().from(character)).toHaveLength(1);
    });

    it('should refresh the character name on a rename without adding a snapshot', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot: first } = mockCharacterSnapshotAggregateFactory();
      const { mockCharacterSnapshot: renamed } = mockCharacterSnapshotAggregateFactory({
        name: 'other-name',
      });

      await sut.save(first);
      const result = await sut.save(renamed);

      expect(result.deduplicated).toBe(true);
      expect(firstRow(await db.select().from(character)).name).toBe('other-name');
      expect(await db.select().from(characterSnapshot)).toHaveLength(1);
    });

    /**
     * Observed imbuements resolve against the seeded catalog and create nothing: `<key>:<tier>` is
     * the same string on both sides. This used to get-or-create a row with null effect values,
     * because no imbuement seeder existed (roadmap 23).
     */
    it('should resolve observed imbuements to seeded catalog rows without adding any', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      const before = await db.select().from(imbuement);

      await sut.save(mockCharacterSnapshot);

      const linked = await db
        .select({ gameKey: imbuement.gameKey, value: imbuement.value })
        .from(snapshotImbuement)
        .innerJoin(imbuement, eq(imbuement.id, snapshotImbuement.imbuementId));

      expect(await db.select().from(imbuement)).toHaveLength(before.length);
      expect(linked.map((row) => row.gameKey).sort()).toEqual([
        'strike:powerful',
        'vampirism:intricate',
      ]);
      // The seeded row carries the effect value the get-or-create row never could.
      expect(linked.every((row) => row.value > 0)).toBe(true);
    });

    it('should reject an imbuement the catalog does not have, naming the reseed', async () => {
      const { sut } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory({
        equipment: [
          {
            slot: EquipSlot.WEAPON,
            itemGameKey: 'falcon bow',
            tier: Tier.EPIC,
            attributes: [],
            imbuements: [
              {
                imbuementGameId: 'telepathy',
                tier: ImbuementTier.BASIC,
                msRemaining: 1_000,
              },
            ],
          },
        ],
      });

      await expect(sut.save(mockCharacterSnapshot)).rejects.toThrow(/db:seed:reference/);
    });
  });

  describe('the stat vector', () => {
    it('should persist the snapshot and its stat vector in the same save', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockFlattenedCharacterSnapshotFactory();

      await sut.save(mockCharacterSnapshot);

      const statRows = await db.select().from(snapshotStat);
      expect(statRows).toHaveLength(2);
      expect(statRows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ statKey: 'atkPct', value: 15, source: 'talent' }),
          // 0.35 per level × 3 levels, kept as the float it actually is.
          expect.objectContaining({
            statKey: 'critChance',
            value: 0.35 * 3,
            source: 'rarity_attr',
          }),
        ]),
      );
    });

    /**
     * The `snapshot_stat.source` Postgres enum has carried `imbuement` since the vocabulary was
     * written, but nothing ever produced one. This is the first row that does.
     */
    it('should persist an imbuement-sourced entry against the real source enum', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockFlattenedCharacterSnapshotFactory(undefined, {
        talentEffects: [],
        rarityAttributes: [],
        imbuementEffects: [
          {
            gameKey: 'strike:powerful',
            effectKey: 'critDmg',
            value: 40,
            bonusEffectKey: 'critChance',
            bonusValue: 5,
          },
        ],
        itemBaseStats: [],
      });

      await sut.save(mockCharacterSnapshot);

      expect(await db.select().from(snapshotStat)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ statKey: 'critDmg', value: 40, source: 'imbuement' }),
          expect.objectContaining({ statKey: 'critChance', value: 5, source: 'imbuement' }),
        ]),
      );
    });

    it('should replace the vector wholesale rather than adding to it', async () => {
      const { sut, db } = await makeSut();
      // A different build, so this inserts a second snapshot rather than deduping.
      const { mockCharacterSnapshot: first } = mockFlattenedCharacterSnapshotFactory();
      const { mockCharacterSnapshot: second } = mockFlattenedCharacterSnapshotFactory(
        { talents: [{ nodeGameKey: 'p_might', rank: 8 }] },
        {
          talentEffects: [
            { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
          ],
          rarityAttributes: [],
          imbuementEffects: [],
          itemBaseStats: [],
        },
      );

      await sut.save(first);
      await sut.save(second);

      // Each snapshot owns exactly one vector; re-flattening never piles rows up.
      const statRows = await db.select().from(snapshotStat);
      expect(statRows.filter((row) => row.value === 12)).toHaveLength(1);
    });

    it('should leave exactly one stat vector when an unchanged build is re-saved', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockFlattenedCharacterSnapshotFactory();

      await sut.save(mockCharacterSnapshot);
      const second = await sut.save(mockCharacterSnapshot);

      expect(second.deduplicated).toBe(true);
      expect(await db.select().from(characterSnapshot)).toHaveLength(1);
      expect(await db.select().from(snapshotStat)).toHaveLength(2);
    });
  });

  describe('schema', () => {
    it('should cascade a character_snapshot delete to all four child tables', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      await sut.save(mockCharacterSnapshot);
      const snapshotId = firstRow(await db.select().from(characterSnapshot)).id;

      await db.delete(characterSnapshot).where(eq(characterSnapshot.id, snapshotId));

      expect(await db.select().from(snapshotTalent)).toHaveLength(0);
      expect(await db.select().from(snapshotEquipment)).toHaveLength(0);
      expect(await db.select().from(snapshotEquipmentAttr)).toHaveLength(0);
      expect(await db.select().from(snapshotImbuement)).toHaveLength(0);
    });

    it('should reject a snapshot_talent row referencing an unknown talent_node', async () => {
      const { sut, db } = await makeSut();
      const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();
      await sut.save(mockCharacterSnapshot);
      const snapshotId = firstRow(await db.select().from(characterSnapshot)).id;

      const error = await rejectedDatabaseError(
        db.insert(snapshotTalent).values({ snapshotId, nodeId: 999_999, rank: 1 }),
      );

      expect(error.code).toBe(PG_ERROR.FOREIGN_KEY_VIOLATION);
    });
  });
});
