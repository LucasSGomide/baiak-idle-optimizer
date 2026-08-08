import { Controller, Get, Inject, Injectable } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';

import { IntegrationTestSetup } from '../../../config/database/integration-test.setup';
import { character, characterSnapshot } from '../../../config/database/schemas/character.schema';
import { seedGameSnapshotFactory } from '../../../config/database/schemas/game-snapshot.schema.integration.mock';
import type { AppDatabase } from '../../../config/modules/database.module';
import { DATABASE, DatabaseModule, resolveHandle } from '../../../config/modules/database.module';
import { TransactionInterceptor } from './transaction.interceptor';

const MOCK_GAME_ID = 'transaction-probe-game-id';
const CAPTURED_AT = new Date('2026-02-01T00:00:00.000Z');

/**
 * Writes the same two tables on every route, so the only difference between them is whether the
 * handler throws afterwards. It resolves its handle exactly like a repository does — that is the
 * mechanism under test.
 */
@Injectable()
class TransactionProbe {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  async writeBoth(gameSnapshotId: number): Promise<void> {
    const handle = resolveHandle(this.db);
    const [row] = await handle
      .insert(character)
      .values({ gameId: MOCK_GAME_ID, name: 'Probe', vocation: 'paladin' })
      .returning({ id: character.id });

    if (row === undefined) throw new Error('Expected the probe insert to return an id');

    await handle.insert(characterSnapshot).values({
      characterId: row.id,
      gameSnapshotId,
      capturedAt: CAPTURED_AT,
      lastSeenAt: CAPTURED_AT,
      level: 100,
      buildHash: 'c'.repeat(64),
    });
  }

  /** Reads through the same resolved handle, so it sees whatever the request has written. */
  async countCharacters(): Promise<number> {
    const rows = await resolveHandle(this.db)
      .select({ id: character.id })
      .from(character)
      .where(eq(character.gameId, MOCK_GAME_ID));

    return rows.length;
  }
}

/** A second injectable resolving independently — two repositories in one request look like this. */
@Injectable()
class SecondTransactionProbe {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  handle(): unknown {
    return resolveHandle(this.db);
  }
}

@Controller('transaction-probe')
class TransactionProbeController {
  constructor(
    @Inject(TransactionProbe) private readonly probe: TransactionProbe,
    @Inject(SecondTransactionProbe) private readonly second: SecondTransactionProbe,
    @Inject(DATABASE) private readonly db: AppDatabase,
  ) {}

  @Get('handles')
  sharedHandle(): { sameAcrossInjectables: boolean; isThePool: boolean } {
    return {
      sameAcrossInjectables: resolveHandle(this.db) === this.second.handle(),
      isThePool: resolveHandle(this.db) === this.db,
    };
  }

  @Get('commit')
  async commit(): Promise<{ seenInRequest: number }> {
    await this.probe.writeBoth(gameSnapshotId);

    return { seenInRequest: await this.probe.countCharacters() };
  }

  @Get('rollback')
  async rollback(): Promise<never> {
    await this.probe.writeBoth(gameSnapshotId);

    throw new Error('Probe failed after writing both tables');
  }
}

/** Set once in `beforeAll`; the probe controller closes over it rather than taking a body. */
let gameSnapshotId: number;

async function makeSut() {
  const setup = await IntegrationTestSetup.getInstance();

  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [() => ({ DATABASE_URL: setup.connectionUri })],
      }),
      DatabaseModule,
    ],
    controllers: [TransactionProbeController],
    providers: [
      TransactionProbe,
      SecondTransactionProbe,
      { provide: APP_INTERCEPTOR, useClass: TransactionInterceptor },
    ],
  }).compile();

  const app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return { app, setup, db: setup.db };
}

/** Counted on the shared pool handle, outside any request — so only committed rows show up. */
async function committedRows(db: IntegrationTestSetupDatabase) {
  const characters = await db
    .select({ id: character.id })
    .from(character)
    .where(eq(character.gameId, MOCK_GAME_ID));
  const snapshots = await db.select({ id: characterSnapshot.id }).from(characterSnapshot);

  return { characters: characters.length, snapshots: snapshots.length };
}

type IntegrationTestSetupDatabase = Awaited<
  ReturnType<typeof IntegrationTestSetup.getInstance>
>['db'];

describe('TransactionInterceptor', () => {
  let app: NestFastifyApplication;
  let db: IntegrationTestSetupDatabase;

  beforeEach(async () => {
    const setup = await IntegrationTestSetup.getInstance();
    await setup.truncateAll();

    ({ seedSnapshotId: gameSnapshotId } = await seedGameSnapshotFactory(setup.db));

    const sut = await makeSut();
    app = sut.app;
    db = sut.db;
  });

  afterEach(async () => {
    await app.close();
  });

  it('should roll back every table the request touched when the handler throws', async () => {
    const response = await app.inject({ method: 'GET', url: '/transaction-probe/rollback' });

    expect(response.statusCode).toBe(500);
    // The whole point of the interceptor: two tables written, neither survives.
    await expect(committedRows(db)).resolves.toEqual({ characters: 0, snapshots: 0 });
  });

  it('should commit every table the request touched when the handler settles', async () => {
    const response = await app.inject({ method: 'GET', url: '/transaction-probe/commit' });

    expect(response.statusCode).toBe(200);
    await expect(committedRows(db)).resolves.toEqual({ characters: 1, snapshots: 1 });
  });

  it('should show a read inside the request the writes made earlier in it', async () => {
    const response = await app.inject({ method: 'GET', url: '/transaction-probe/commit' });

    // Read through the same transaction, before it committed.
    expect(response.json<{ seenInRequest: number }>().seenInRequest).toBe(1);
  });

  it('should give two injectables in one request the same transaction, not two connections', async () => {
    const response = await app.inject({ method: 'GET', url: '/transaction-probe/handles' });

    expect(response.json()).toEqual({ sameAcrossInjectables: true, isThePool: false });
  });

  it('should write through the pool when there is no request at all', async () => {
    const probe = new TransactionProbe(db as AppDatabase);

    await probe.writeBoth(gameSnapshotId);

    // The CLI path: no interceptor, no ambient transaction, and the write still lands.
    await expect(committedRows(db)).resolves.toEqual({ characters: 1, snapshots: 1 });
  });
});
