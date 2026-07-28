import { sql } from 'drizzle-orm';

import { firstRow, IntegrationTestSetup } from './integration-test.setup';

async function makeSut() {
  const harness = await IntegrationTestSetup.getInstance();

  return { sut: harness, harness, db: harness.db };
}

describe('IntegrationTestSetup', () => {
  describe('getInstance', () => {
    it('should return the same instance across two calls in one worker', async () => {
      const first = await IntegrationTestSetup.getInstance();
      const second = await IntegrationTestSetup.getInstance();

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

  describe('firstRow', () => {
    it('should return the row a query returned', async () => {
      const { db } = await makeSut();
      const result = await db.execute<{ value: number }>(sql`SELECT 1 AS value`);

      expect(firstRow(result.rows).value).toBe(1);
    });

    it('should fail with its own message when the query returned nothing', async () => {
      const { db } = await makeSut();
      const result = await db.execute<{ value: number }>(sql`SELECT 1 AS value WHERE false`);

      // The point of the helper: a real message here rather than a `Cannot read properties of
      // undefined` several lines further down whichever test hit it.
      expect(() => firstRow(result.rows)).toThrow(
        'Expected the query to return at least one row, but it returned none',
      );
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
