import { toStatCalibrationSet } from '../../application/read/stat-calibration.mapper';
import { IntegrationTestSetup } from '../../config/database/integration-test.setup';
import { seedStatCalibrations } from '../../config/database/seeders/stat-calibration.seeder';
import type { ReferenceSources } from '../../config/database/seeders/reference-source.type';
import { PlannerObjective } from '../../domain/value-object/planner-objective.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { DrizzleStatCalibrationDao } from './stat-calibration.drizzle.dao';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: new DrizzleStatCalibrationDao(harness.db), harness, db: harness.db };
}

async function seed(db: Awaited<ReturnType<typeof makeSut>>['db']) {
  await seedStatCalibrations({ db, sources: {} as ReferenceSources, snapshotId: 0 });
}

describe('DrizzleStatCalibrationDao', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  describe('listCalibrations', () => {
    it('should return nothing before the calibration is seeded', async () => {
      const { sut } = await makeSut();

      await expect(sut.listCalibrations()).resolves.toEqual([]);
    });

    it('should read a weight back with its provenance intact', async () => {
      const { sut, db } = await makeSut();
      await seed(db);

      const rows = await sut.listCalibrations();
      const atkPct = rows.find((row) => row.statKey === 'atkPct');

      expect(atkPct?.weight).toBe(1.56);
      expect(atkPct?.observable).toBe('damage_rate');
      expect(atkPct?.measuredFrom).toBe(22);
      expect(atkPct?.measuredTo).toBe(8);
      expect(atkPct?.captureIds.length).toBeGreaterThan(1);
      expect(atkPct?.measuredAt).toBeInstanceOf(Date);
    });

    it('should return a null vocation as null rather than as a missing key', async () => {
      const { sut, db } = await makeSut();
      await seed(db);

      const rows = await sut.listCalibrations();

      expect(rows.find((row) => row.statKey === 'atkPct')?.vocation).toBeNull();
    });
  });

  /** The DAO and the picking rule together — what the ladder actually asks. */
  describe('with toStatCalibrationSet', () => {
    it('should give the same stat opposite weights for two vocations', async () => {
      const { sut, db } = await makeSut();
      await seed(db);

      const set = toStatCalibrationSet(await sut.listCalibrations());
      const knight = set.find('special_tactics', PlannerObjective.DPS, Vocation.KNIGHT);
      const paladin = set.find('special_tactics', PlannerObjective.DPS, Vocation.PALADIN);

      expect(knight?.weight).toBeGreaterThan(0);
      expect(paladin?.weight).toBeLessThan(0);
      expect(paladin?.spansZero).toBe(true);
    });

    it('should fall back to the vocation-agnostic weight for a stat measured once', async () => {
      const { sut, db } = await makeSut();
      await seed(db);

      const set = toStatCalibrationSet(await sut.listCalibrations());

      expect(set.find('atkPct', PlannerObjective.DPS, Vocation.DRUID)?.weight).toBe(1.56);
    });

    it('should survive every seeded row passing the value object’s own rules', async () => {
      const { sut, db } = await makeSut();
      await seed(db);

      const rows = await sut.listCalibrations();
      const set = toStatCalibrationSet(rows);

      // The mapper drops unusable rows silently, so an equal count is what proves the seeded data
      // is legal rather than quietly discarded.
      expect(set.all).toHaveLength(rows.length);
    });
  });
});
