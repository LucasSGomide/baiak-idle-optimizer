import { sql } from 'drizzle-orm';

import { firstRow, IntegrationTestHarness } from './integration-test.harness';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  return { sut: harness, harness, db: harness.db };
}

describe('IntegrationTestHarness', () => {
  describe('getInstance', () => {
    it('should return the same instance across two calls in one worker', async () => {
      const first = await IntegrationTestHarness.getInstance();
      const second = await IntegrationTestHarness.getInstance();

      expect(second).toBe(first);
    });

    it('should run the committed migrations on boot', async () => {
      const { db } = await makeSut();

      const result = await db.execute<{ exists: boolean }>(sql`
        SELECT EXISTS (
          SELECT 1 FROM pg_tables
          WHERE schemaname = 'drizzle' AND tablename = '__drizzle_migrations'
        ) AS exists
      `);

      expect(firstRow(result.rows).exists).toBe(true);
    });
  });

  describe('truncateAll', () => {
    afterEach(async () => {
      const { db } = await makeSut();
      await db.execute(sql`DROP TABLE IF EXISTS harness_probe`);
    });

    it('should empty every table and restart its identity sequence', async () => {
      const { sut, db } = await makeSut();
      await db.execute(sql`
        CREATE TABLE harness_probe (
          id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          label text NOT NULL
        )
      `);
      await db.execute(sql`INSERT INTO harness_probe (label) VALUES ('any-label')`);

      await sut.truncateAll();
      await db.execute(sql`INSERT INTO harness_probe (label) VALUES ('any-other-label')`);

      const result = await db.execute<{ id: string; label: string }>(
        sql`SELECT id, label FROM harness_probe`,
      );

      expect(result.rows).toEqual([{ id: '1', label: 'any-other-label' }]);
    });
  });
});
