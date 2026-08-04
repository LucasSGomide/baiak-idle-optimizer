import { eq, sql } from 'drizzle-orm';

import {
  firstRow,
  IntegrationTestSetup,
  PG_ERROR,
  rejectedDatabaseError,
} from '../../integration-test.setup';
import { seedGameSnapshotFactory } from '../../schemas/game-snapshot.schema.integration.mock';
import { imbuement } from '../../schemas/imbuement.schema';
import { item } from '../../schemas/item.schema';
import { loadReferenceSources } from '../reference-source.util';
import type { SeederContext } from '../static-data.seeder';
import { seedImbuements } from './imbuements.seeder';
import { seedItems } from './items.seeder';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();
  const sources = loadReferenceSources();

  const contextFor = async (sha256: string): Promise<SeederContext> => {
    const { seedSnapshotId } = await seedGameSnapshotFactory(harness.db, sha256);

    return { db: harness.db, sources, snapshotId: seedSnapshotId };
  };

  return { sut: seedImbuements, harness, db: harness.db, sources, contextFor };
}

describe('seedImbuements', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert one row per imbuement and tier', async () => {
    const { sut, db, sources, contextFor } = await makeSut();

    await sut(await contextFor('a'.repeat(64)));

    const rows = await db.select().from(imbuement);

    // 22 imbuements crossed with the three-rung tier ladder.
    expect(rows).toHaveLength(66);
    expect(sources.imbuements.imbuements).toHaveLength(22);
  });

  it('should carry the source values onto the columns', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const row = firstRow(
      await db.select().from(imbuement).where(eq(imbuement.gameKey, 'vampirism:powerful')),
    );

    expect(row).toMatchObject({
      gameId: 'vampirism',
      name: 'Vampirism',
      category: 'life leech',
      tier: 'powerful',
      effectKey: 'lifeLeech',
      value: 25,
      goldCost: 250_000,
      durationMs: 86_400_000,
      bonusEffectKey: null,
      bonusValue: null,
    });
  });

  it('should give Strike its crit-chance bonus at all three tiers and no other imbuement one', async () => {
    const { sut, db, contextFor } = await makeSut();
    await sut(await contextFor('a'.repeat(64)));

    const withBonus = await db
      .select()
      .from(imbuement)
      .where(sql`${imbuement.bonusEffectKey} IS NOT NULL`);

    expect(withBonus).toHaveLength(3);
    expect(withBonus.every((row) => row.name === 'Strike' && row.bonusValue === 5)).toBe(true);
  });

  it('should stay at 66 rows on a re-run, advancing only last_seen_snapshot_id', async () => {
    const { sut, db, contextFor } = await makeSut();
    const first = await contextFor('a'.repeat(64));
    await sut(first);
    const second = await contextFor('b'.repeat(64));

    await sut(second);

    const rows = await db.select().from(imbuement);
    const row = firstRow(rows.filter((entry) => entry.gameKey === 'vampirism:powerful'));

    expect(rows).toHaveLength(66);
    expect(row.firstSeenSnapshotId).toBe(first.snapshotId);
    expect(row.lastSeenSnapshotId).toBe(second.snapshotId);
  });

  /**
   * The join that the whole slice exists for. A category string that does not match `imb_cats`
   * returns no rows rather than erroring, so "every imbuable item has an imbuement" is the check —
   * eyeballing the strings is exactly what would miss it.
   */
  it('should offer at least one imbuement to every item that has imbuement slots', async () => {
    const { sut, db, contextFor } = await makeSut();
    const context = await contextFor('a'.repeat(64));
    await seedItems(context);
    await sut(context);

    const unmatched = await db.execute<{ game_key: string }>(sql`
      SELECT i.game_key
      FROM ${item} i
      WHERE cardinality(i.imb_cats) > 0
        AND NOT EXISTS (
          SELECT 1 FROM ${imbuement} m WHERE m.category = ANY(i.imb_cats)
        )
    `);

    expect(unmatched.rows).toEqual([]);
  });

  it('should resolve all 18 item categories, leaving no imbuement category unused', async () => {
    const { sut, db, contextFor } = await makeSut();
    const context = await contextFor('a'.repeat(64));
    await seedItems(context);
    await sut(context);

    const orphans = await db.execute<{ category: string }>(sql`
      SELECT DISTINCT m.category
      FROM ${imbuement} m
      WHERE NOT EXISTS (
        SELECT 1 FROM ${item} i WHERE m.category = ANY(i.imb_cats)
      )
    `);

    expect(orphans.rows).toEqual([]);
  });

  describe('the migration', () => {
    it('should reject a second imbuement with the same game key', async () => {
      const { sut, db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));
      await sut(context);

      const error = await rejectedDatabaseError(
        db.insert(imbuement).values({
          gameKey: 'vampirism:powerful',
          gameId: 'vampirism',
          name: 'A duplicate',
          category: 'life leech',
          tier: 'powerful',
          effectKey: 'lifeLeech',
          value: 25,
          goldCost: 250_000,
          durationMs: 86_400_000,
          firstSeenSnapshotId: context.snapshotId,
          lastSeenSnapshotId: context.snapshotId,
        }),
      );

      expect(error.code).toBe(PG_ERROR.UNIQUE_VIOLATION);
      expect(error.constraint).toBe('imbuement_game_key_key');
    });

    it('should require every value column and keep only the bonus pair nullable', async () => {
      const { db } = await makeSut();

      const columns = await db.execute<{ column_name: string; is_nullable: string }>(sql`
        SELECT column_name, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'imbuement'
          AND column_name IN ('category', 'effect_key', 'value', 'gold_cost', 'duration_ms',
                              'bonus_effect_key', 'bonus_value')
        ORDER BY column_name
      `);

      expect(columns.rows).toEqual([
        { column_name: 'bonus_effect_key', is_nullable: 'YES' },
        { column_name: 'bonus_value', is_nullable: 'YES' },
        { column_name: 'category', is_nullable: 'NO' },
        { column_name: 'duration_ms', is_nullable: 'NO' },
        { column_name: 'effect_key', is_nullable: 'NO' },
        { column_name: 'gold_cost', is_nullable: 'NO' },
        { column_name: 'value', is_nullable: 'NO' },
      ]);
    });

    it('should reject a null category', async () => {
      const { db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));

      const error = await rejectedDatabaseError(
        db.execute(sql`
          INSERT INTO imbuement (game_key, game_id, name, category, tier, effect_key, value, gold_cost,
                                 duration_ms, first_seen_snapshot_id, last_seen_snapshot_id)
          VALUES ('any:basic', 'any', 'Any', NULL, 'basic', 'lifeLeech', 1, 1, 1,
                  ${context.snapshotId}::bigint, ${context.snapshotId}::bigint)
        `),
      );

      expect(error.code).toBe(PG_ERROR.NOT_NULL_VIOLATION);
    });

    it('should accept a null bonus_effect_key and bonus_value', async () => {
      const { sut, db, contextFor } = await makeSut();
      await sut(await contextFor('a'.repeat(64)));

      const row = firstRow(
        await db.select().from(imbuement).where(eq(imbuement.gameKey, 'swiftness:basic')),
      );

      expect(row.bonusEffectKey).toBeNull();
      expect(row.bonusValue).toBeNull();
    });

    it('should reject a tier outside the ImbuementTier enum', async () => {
      const { db, contextFor } = await makeSut();
      const context = await contextFor('a'.repeat(64));

      const error = await rejectedDatabaseError(
        db.execute(sql`
          INSERT INTO imbuement (game_key, game_id, name, category, tier, effect_key, value, gold_cost,
                                 duration_ms, first_seen_snapshot_id, last_seen_snapshot_id)
          VALUES ('vampirism:mythical', 'vampirism', 'Vampirism', 'life leech', 'mythical', 'lifeLeech', 99,
                  1, 1, ${context.snapshotId}::bigint, ${context.snapshotId}::bigint)
        `),
      );

      expect(error.message).toMatch(/invalid input value for enum "ImbuementTier"/);
    });
  });
});
