import { eq } from 'drizzle-orm';

import { IntegrationTestSetup } from '../integration-test.setup';
import { statCalibration } from '../schemas/stat-calibration.schema';
import type { ReferenceSources } from './reference-source.type';
import { seedStatCalibrations } from './stat-calibration.seeder';
import type { SeederContext } from './static-data.seeder';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  // The calibration is our own measurement, not game reference data, so it reads neither of these.
  const context: SeederContext = {
    db: harness.db,
    sources: {} as ReferenceSources,
    snapshotId: 0,
  };

  return { sut: seedStatCalibrations, harness, db: harness.db, context };
}

describe('seedStatCalibrations', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should seed every measured weight', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const rows = await db.select().from(statCalibration);

    expect(rows).toHaveLength(6);
    expect(rows.map((row) => row.statKey)).toEqual(
      expect.arrayContaining(['atkPct', 'critChance', 'dmg_holy', 'attackSpeedPct']),
    );
  });

  it('should be idempotent — re-running leaves the calibration unchanged', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const before = await db.select().from(statCalibration).orderBy(statCalibration.id);
    await sut(context);
    const after = await db.select().from(statCalibration).orderBy(statCalibration.id);

    expect(after).toHaveLength(before.length);
    expect(after.map((row) => [row.statKey, row.vocation, row.weight])).toEqual(
      before.map((row) => [row.statKey, row.vocation, row.weight]),
    );
  });

  it('should keep both vocations of a stat whose worth depends on who holds it', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const rows = await db
      .select()
      .from(statCalibration)
      .where(eq(statCalibration.statKey, 'special_tactics'));

    // The whole reason `vocation` is in the unique key: +0.56 on the knight, negative on the
    // paladin. A flat table would have collapsed these into one row.
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.vocation === 'knight')?.weight).toBeGreaterThan(0);
    expect(rows.find((row) => row.vocation === 'paladin')?.weight).toBeLessThan(0);
  });

  it('should collide a vocation-agnostic row with itself rather than duplicating it', async () => {
    const { sut, db, context } = await makeSut();

    // NULLS NOT DISTINCT — without it a null vocation never conflicts and every re-seed doubles
    // the row.
    await sut(context);
    await sut(context);
    const rows = await db
      .select()
      .from(statCalibration)
      .where(eq(statCalibration.statKey, 'atkPct'));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.vocation).toBeNull();
  });

  /**
   * Roadmap 38 gap A's answer. The reconciliation **confirmed** the zero rather than correcting it:
   * the attacks are recorded, ticks are one per attack, and damage per attack falls by what the
   * attack rate rises because the party's output is bound by what is alive to hit. So the weight is
   * unchanged and `isExplained` is what moved — a measured zero with a mechanism behind it, not an
   * anomaly parked in the table.
   */
  it('should record the explained zero rather than omitting the stat', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const rows = await db
      .select()
      .from(statCalibration)
      .where(eq(statCalibration.statKey, 'attackSpeedPct'));

    expect(rows[0]?.weight).toBe(0);
    expect(rows[0]?.isExplained).toBe(true);
    expect(rows[0]?.observable).toBe('attack_interval');
    // No interval on purpose: a mechanism that produces zero, not an estimate that brackets it.
    expect(rows[0]?.intervalLow).toBeNull();
    expect(rows[0]?.intervalHigh).toBeNull();
  });

  it('should leave one attackSpeedPct row when the seeder is re-run', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    await sut(context);
    const rows = await db
      .select()
      .from(statCalibration)
      .where(eq(statCalibration.statKey, 'attackSpeedPct'));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.weight).toBe(0);
  });

  it('should record every source capture rather than a single pair', async () => {
    const { sut, db, context } = await makeSut();

    await sut(context);
    const rows = await db
      .select()
      .from(statCalibration)
      .where(eq(statCalibration.statKey, 'atkPct'));

    expect(rows[0]?.captureIds.length).toBeGreaterThan(1);
  });
});
