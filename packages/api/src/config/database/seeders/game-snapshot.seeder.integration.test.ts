import { gameSnapshot } from '../schemas/game-snapshot.schema';
import { firstRow, IntegrationTestHarness } from '../integration-test.harness';
import { resolveGameSnapshot } from './game-snapshot.seeder';
import type { ReferenceSources } from './reference-source.type';
import { loadReferenceSources } from './reference-source.util';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const sources = loadReferenceSources();

  return { sut: resolveGameSnapshot, harness, db: harness.db, sources };
}

/** The same sources with one monster's hp nudged — a changed payload, nothing else. */
function withChangedPayload(sources: ReferenceSources): ReferenceSources {
  const [firstKey] = Object.keys(sources.monsters.monsters);
  const changed = structuredClone(sources);
  const monster = changed.monsters.monsters[firstKey as string];

  if (monster === undefined) throw new Error('Expected data/monsters.json to carry a monster');
  monster.hp += 1;

  return changed;
}

describe('resolveGameSnapshot', () => {
  afterEach(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should insert exactly one snapshot carrying the bundle URL, sha256 and fetch time', async () => {
    const { sut, db, sources } = await makeSut();

    const { snapshotId, reused } = await sut(db, sources);
    const rows = await db.select().from(gameSnapshot);
    const row = firstRow(rows);

    expect(rows).toHaveLength(1);
    expect(reused).toBe(false);
    expect(row.id).toBe(snapshotId);
    expect(row.bundleUrl).toBe(sources.monsters._source);
    expect(row.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(row.fetchedAt.toISOString()).toBe(
      new Date(sources.serverConfig._fetched as string).toISOString(),
    );
  });

  it('should store monster_mult and active_events verbatim from the server config', async () => {
    const { sut, db, sources } = await makeSut();

    await sut(db, sources);
    const row = firstRow(await db.select().from(gameSnapshot));

    expect(row.monsterMult).toEqual(sources.serverConfig['adminConfig.monsterMult']);
    expect(row.activeEvents).toEqual(sources.serverConfig['adminConfig.events']);
  });

  it('should reuse the existing snapshot when re-run over unchanged sources', async () => {
    const { sut, db, sources } = await makeSut();
    const first = await sut(db, sources);

    const second = await sut(db, sources);

    expect(second).toEqual({ snapshotId: first.snapshotId, reused: true });
    expect(await db.select().from(gameSnapshot)).toHaveLength(1);
  });

  it('should insert a second snapshot with a different sha256 when a source payload changes', async () => {
    const { sut, db, sources } = await makeSut();
    const first = await sut(db, sources);

    const second = await sut(db, withChangedPayload(sources));
    const rows = await db.select().from(gameSnapshot);

    expect(second.reused).toBe(false);
    expect(second.snapshotId).not.toBe(first.snapshotId);
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.sha256)).size).toBe(2);
  });
});
