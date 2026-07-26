import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';

import { IntegrationTestHarness } from '../database/integration-test.harness';
import { AppDatabase, DATABASE, DatabaseModule } from './database.module';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ DATABASE_URL: harness.connectionUri })],
      }),
      DatabaseModule,
    ],
  }).compile();

  const sut = module.get<AppDatabase>(DATABASE);

  return { sut, module, harness };
}

describe('DatabaseModule', () => {
  it('should build a working connection from the config module DATABASE_URL', async () => {
    const { sut, module } = await makeSut();

    const result = await sut.execute<{ value: number }>(sql`SELECT 1 AS value`);

    expect(result.rows[0].value).toBe(1);

    await module.close();
  });
});
