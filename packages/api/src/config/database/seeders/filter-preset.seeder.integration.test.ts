import { eq, isNull, sql } from 'drizzle-orm';

import { firstRow, IntegrationTestSetup } from '../integration-test.setup';
import { filterPreset } from '../schemas/filter-preset.schema';
import { seedFilterPresets } from './filter-preset.seeder';
import type { SeederContext } from './static-data.seeder';
import { PlannerObjective } from '../../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../../domain/value-object/vocation.enum';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  // Presets are ours rather than the game's, so the seeder ignores `sources` and `snapshotId` —
  // passed as empty on purpose, to prove it.
  const context = {
    db: harness.db,
    sources: {} as SeederContext['sources'],
    snapshotId: 0,
  } satisfies SeederContext;

  return { sut: seedFilterPresets, harness, db: harness.db, context };
}

describe('seedFilterPresets', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should be idempotent — re-running leaves one row per key and vocation', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const { count: afterFirst } = firstRow(
      await db.select({ count: sql<number>`count(*)::int` }).from(filterPreset),
    );

    await sut(context);
    const { count: afterSecond } = firstRow(
      await db.select({ count: sql<number>`count(*)::int` }).from(filterPreset),
    );

    expect(afterFirst).toBeGreaterThan(0);
    expect(afterSecond).toBe(afterFirst);
  });

  it('should collapse a re-seeded shared preset onto itself rather than duplicating it', async () => {
    const { sut, db, context } = await makeSut();
    await sut(context);

    // `NULLS NOT DISTINCT` is the whole reason a vocation-agnostic row does not accumulate: in plain
    // Postgres, NULL never equals NULL and the unique key would not fire.
    await db.insert(filterPreset).values({
      key: 'shared_probe',
      vocation: null,
      name: 'Probe',
      description: 'A vocation-agnostic preset, inserted twice',
      objective: 'dps',
      emphasis: { atkPct: 1 },
    });
    await db
      .insert(filterPreset)
      .values({
        key: 'shared_probe',
        vocation: null,
        name: 'Probe again',
        description: 'A vocation-agnostic preset, inserted twice',
        objective: 'dps',
        emphasis: { atkPct: 1 },
      })
      .onConflictDoUpdate({
        target: [filterPreset.key, filterPreset.vocation],
        set: { name: sql`excluded.name` },
      });

    const rows = await db.select().from(filterPreset).where(eq(filterPreset.key, 'shared_probe'));

    expect(rows).toHaveLength(1);
    expect(firstRow(rows).name).toBe('Probe again');
  });

  it('should seed at least one preset for every one of the five vocations', async () => {
    const { sut, db, context } = await makeSut();
    await sut(context);

    const perVocation = await db
      .select({ vocation: filterPreset.vocation, count: sql<number>`count(*)::int` })
      .from(filterPreset)
      .groupBy(filterPreset.vocation);

    for (const vocation of Object.values(Vocation)) {
      expect(perVocation.find((row) => row.vocation === vocation)?.count).toBeGreaterThan(0);
    }
  });

  it('should not seed the five bare objectives as rows', async () => {
    const { sut, db, context } = await makeSut();
    await sut(context);

    // They are `FilterPreset.forObjective`, appended in the domain. Rows carrying an emphasis of 1
    // per `FLAT_WEIGHTS` key would be a second copy of that table.
    const rows = await db
      .select({ key: filterPreset.key })
      .from(filterPreset)
      .where(isNull(filterPreset.vocation));

    expect(rows.map((row) => row.key)).not.toContain(PlannerObjective.DPS);
  });

  it('should give every seeded preset a non-empty emphasis map', async () => {
    const { sut, db, context } = await makeSut();
    await sut(context);

    const rows = await db
      .select({ key: filterPreset.key, emphasis: filterPreset.emphasis })
      .from(filterPreset);

    for (const row of rows) {
      expect(Object.keys(row.emphasis).length).toBeGreaterThan(0);
    }
  });
});
