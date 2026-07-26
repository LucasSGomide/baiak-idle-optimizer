# Integration testing reference

Covers everything that needs a real Postgres: `infrastructure/repository/*.repository.ts`,
`infrastructure/dao/*.dao.ts`, migrations, seeders, and `entry-point/http/*.controller.ts`.

All files use the `.integration.test.ts` suffix and sit next to the code they test. All rules from
[General](./general.md) apply, **except mock assertion completeness** — integration tests assert on
real rows and real responses, not on calls.

Docker must be running.

## The harness

Every integration test goes through one shared harness. **Never call `new PostgreSqlContainer()` in
a test file** — one container per test file makes the suite unusable.

Its contract:

| Member | Purpose |
| --- | --- |
| `IntegrationTestHarness.getInstance()` | boots the container once per Jest worker, runs migrations, returns the singleton |
| `.db` | the Drizzle `NodePgDatabase` — pass it to the repository/DAO under test |
| `.seedStaticData()` | runs `config/database/seeders` for baseline reference rows |
| `.truncateAll()` | truncates every table except the migrations table, restarting identities |
| `.shutdown()` | stops the container (called by the global setup file, not by tests) |

### `packages/api/src/config/database/integration-test.harness.ts`

Create this file on first use if it doesn't exist yet.

```typescript
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';

// Barrel files are banned (docs/naming.md) — import every schema module explicitly
// and add new ones here as they are created.
import { characters } from './schemas/character.schema';

const schema = { characters };

export type IntegrationTestDatabase = NodePgDatabase<typeof schema>;

export class IntegrationTestHarness {
  private static instance: Promise<IntegrationTestHarness> | undefined;

  private constructor(
    private readonly container: StartedPostgreSqlContainer,
    private readonly pool: Pool,
    readonly db: IntegrationTestDatabase,
  ) {}

  static getInstance(): Promise<IntegrationTestHarness> {
    IntegrationTestHarness.instance ??= IntegrationTestHarness.boot();
    return IntegrationTestHarness.instance;
  }

  static get isBooted(): boolean {
    return IntegrationTestHarness.instance !== undefined;
  }

  private static async boot(): Promise<IntegrationTestHarness> {
    const container = await new PostgreSqlContainer('postgres:16-alpine').start();
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const db = drizzle(pool, { schema });

    await migrate(db, { migrationsFolder: 'src/config/database/migrations' });

    return new IntegrationTestHarness(container, pool, db);
  }

  async truncateAll(): Promise<void> {
    const { rows } = await this.pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename NOT LIKE '__drizzle%'`,
    );
    if (rows.length === 0) return;

    const tables = rows.map((row) => `"public"."${row.tablename}"`).join(', ');
    await this.db.execute(sql.raw(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`));
  }

  async shutdown(): Promise<void> {
    await this.pool.end();
    await this.container.stop();
    IntegrationTestHarness.instance = undefined;
  }
}
```

`connectionString` is passed straight to the pool — the container URI never goes through
`process.env`, so the "no `process.env` outside `config/`" rule is not bent.

### `packages/api/test/setup-integration.ts`

Registered as `setupFilesAfterEach` in the Jest integration project. It stops the container once
per worker, so no test file ever owns `shutdown()`:

```typescript
import { IntegrationTestHarness } from '../src/config/database/integration-test.harness';

afterAll(async () => {
  if (IntegrationTestHarness.isBooted) {
    await (await IntegrationTestHarness.getInstance()).shutdown();
  }
});
```

Give the integration project a generous `testTimeout` (60s) — the first file in a worker pays the
container boot.

## Repository and DAO tests

### `makeSut`

Always `async`, because it awaits the harness.

```typescript
async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const sut = new DrizzleCharacterRepository(harness.db);

  const mockCharacterId = 'a6e1e25a-2cec-4f79-a983-1a3c95b7a533';

  return { sut, harness, db: harness.db, mockCharacterId };
}
```

`makeSut` returns `harness` so lifecycle hooks can seed and truncate.

### Seed factories

Seed helpers live in a colocated `.integration.mock.ts` so they can never leak into a unit test.
They build **real domain objects** and take the fixed ids as parameters.

```typescript
// infrastructure/repository/character.repository.integration.mock.ts

type SeedCharacterParamsType = {
  mockCharacterId: string;
};

export function seedCharacterTestDataFactory(params: SeedCharacterParamsType) {
  const seedCharacter = Character.create({
    id: params.mockCharacterId,
    name: 'any-name',
    vocation: Vocation.KNIGHT,
    level: 8,
  });

  return { seedCharacter };
}
```

Baseline reference data comes from `harness.seedStaticData()` — never hardcode rows the seeders
already own.

### Read / Write split

Describe blocks split into `Read Operations` and `Write Operations`. Reads seed once and share the
dataset; writes reseed per test.

```typescript
describe('DrizzleCharacterRepository', () => {
  describe('Read Operations', () => {
    beforeAll(async () => {
      const { sut, mockCharacterId } = await makeSut();
      const { seedCharacter } = seedCharacterTestDataFactory({ mockCharacterId });
      await sut.save(seedCharacter);
    });

    afterAll(async () => {
      const { harness } = await makeSut();
      await harness.truncateAll();
    });

    describe('findById', () => {
      it('should return the character when it exists', async () => {
        const { sut, mockCharacterId } = await makeSut();

        const result = await sut.findById(mockCharacterId);

        expect(result?.id).toBe(mockCharacterId);
        expect(result?.name).toBe('any-name');
      });

      it('should return null when the character does not exist', async () => {
        const { sut } = await makeSut();

        expect(await sut.findById(randomUUID())).toBeNull();
      });
    });
  });

  describe('Write Operations', () => {
    beforeEach(async () => {
      const { sut, mockCharacterId } = await makeSut();
      const { seedCharacter } = seedCharacterTestDataFactory({ mockCharacterId });
      await sut.save(seedCharacter);
    });

    afterEach(async () => {
      const { harness } = await makeSut();
      await harness.truncateAll();
    });

    describe('save', () => {
      it('should update an existing character', async () => {
        const { sut, mockCharacterId } = await makeSut();

        const existing = await sut.findById(mockCharacterId);
        existing!.levelUp();
        await sut.save(existing!);

        expect((await sut.findById(mockCharacterId))?.level).toBe(9);
      });
    });
  });
});
```

Reads use `beforeAll`/`afterAll`; writes use `beforeEach`/`afterEach`. No test calls `shutdown()`.

### What to assert

- **Round-tripping.** Save a domain object, read it back, assert the domain object comes back
  equivalent. This is where the mapper (gotcha #3) is actually verified — a mapper unit test does
  not prove the column types line up.
- Null/empty results for missing rows.
- Filtering, ordering and pagination in DAO queries — assert on ids in the expected order.
- Constraint violations surfacing as domain-meaningful errors, not raw driver errors.
- Read the row directly with `harness.db` when the repository's own reader would hide a bug
  (e.g. asserting a soft-delete column is set rather than trusting `findById` returning null).

## Controller tests

Controllers get **no unit tests**. They are covered end-to-end through the real Nest application
(`docs/architecture-api.md`), which is also what verifies the DTO validation pipe, the exception
filters and the status codes.

```typescript
async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();

  const module = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(DATABASE)
    .useValue(harness.db)
    .compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, harness };
}
```

Build the app in `beforeAll`, close it in `afterAll`, truncate between write tests. Drive it with
`app.inject()` — never a real socket:

```typescript
it('should create a character and return 201', async () => {
  const { app } = await makeSut();

  const response = await app.inject({
    method: 'POST',
    url: '/characters',
    payload: { name: 'any-name', vocation: Vocation.KNIGHT },
  });

  expect(response.statusCode).toBe(201);
  expect(response.json()).toEqual(expect.objectContaining({ name: 'any-name' }));
});

it('should return 400 when the vocation is invalid', async () => {
  const { app } = await makeSut();

  const response = await app.inject({
    method: 'POST',
    url: '/characters',
    payload: { name: 'any-name', vocation: 'not-a-vocation' },
  });

  expect(response.statusCode).toBe(400);
});
```

Assert per route: the happy path with its status code and response body shape, one validation
rejection, and each domain error's mapped status code. Do not re-test business rules already
covered by the use case and domain tests — here you are testing the wiring, the contract and the
status codes.

## Key rules

- One harness, one container per Jest worker. Never boot a container in a test file.
- `shutdown()` belongs to `test/setup-integration.ts` only.
- Fixed UUIDs for seeded rows that tests assert on; `randomUUID()` for "does not exist" probes.
- Truncate, don't `DROP` — migrations run once per worker.
- Integration seed helpers always use `.integration.mock.ts`.
