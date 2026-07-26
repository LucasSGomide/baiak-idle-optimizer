import { Test } from '@nestjs/testing';
import { desc } from 'drizzle-orm';

import {
  character,
  characterSnapshot,
  snapshotEquipment,
  snapshotEquipmentAttr,
  snapshotImbuement,
  snapshotStat,
  snapshotTalent,
} from '../../config/database/schemas/character.schema';
import { gameSnapshot } from '../../config/database/schemas/game-snapshot.schema';
import { imbuement } from '../../config/database/schemas/imbuement.schema';
import { firstRow, IntegrationTestHarness } from '../../config/database/integration-test.harness';
import { DATABASE } from '../../config/modules/database.module';
import { CHARACTER_SNAPSHOT_REPOSITORY } from '../../domain/repository/character-snapshot.repository';
import { DrizzleStatReferenceDao } from '../../infrastructure/dao/stat-reference.drizzle.dao';
import { DrizzleCharacterSnapshotRepository } from '../../infrastructure/repository/character-snapshot.drizzle.repository';
import { BAIAK_GAME_CLIENT } from '../client/baiak-game.client';
import {
  mockBaiakGameClientFactory,
  mockParsedCharacterFactory,
} from '../client/baiak-game.client.mock';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { SnapshotCharactersUseCase } from './snapshot-characters.use-case';
import { StatFlatteningService } from './stat-flattening.service';

async function makeSut() {
  const harness = await IntegrationTestHarness.getInstance();
  const { mockBaiakGameClient } = mockBaiakGameClientFactory();

  const module = await Test.createTestingModule({
    providers: [
      SnapshotCharactersUseCase,
      StatFlatteningService,
      { provide: BAIAK_GAME_CLIENT, useValue: mockBaiakGameClient },
      { provide: CHARACTER_SNAPSHOT_REPOSITORY, useClass: DrizzleCharacterSnapshotRepository },
      { provide: STAT_REFERENCE_DAO, useClass: DrizzleStatReferenceDao },
      { provide: DATABASE, useValue: harness.db },
    ],
  }).compile();

  const sut = module.get(SnapshotCharactersUseCase);

  return { sut, harness, db: harness.db, mockBaiakGameClient };
}

describe('SnapshotCharactersUseCase (integration)', () => {
  beforeAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
    await harness.seedStaticData();
  }, 120_000);

  afterEach(async () => {
    const { db } = await makeSut();
    await db.delete(character);
    await db.delete(imbuement);
  });

  afterAll(async () => {
    const { harness } = await makeSut();
    await harness.truncateAll();
  });

  it('should create the character and a full snapshot with talent, equipment, imbuement and stat rows', async () => {
    const { sut, db } = await makeSut();

    const result = await sut.execute();

    expect(result).toEqual({ seen: 1, inserted: 1, deduplicated: 0 });

    const characterRow = firstRow(await db.select().from(character));
    expect(characterRow.gameId).toBe('any-game-id');

    expect(await db.select().from(characterSnapshot)).toHaveLength(1);
    expect(await db.select().from(snapshotTalent)).toHaveLength(2);
    expect(await db.select().from(snapshotEquipment)).toHaveLength(2);
    expect(await db.select().from(snapshotEquipmentAttr)).toHaveLength(2);
    expect(await db.select().from(snapshotImbuement)).toHaveLength(2);

    // Flattening ran for the newly inserted snapshot, with an explainable source on every row.
    const statRows = await db.select().from(snapshotStat);
    expect(statRows.length).toBeGreaterThan(0);
    expect(statRows.some((row) => row.source === 'talent')).toBe(true);
    expect(statRows.some((row) => row.source === 'rarity_attr')).toBe(true);
    expect(statRows.some((row) => row.source === 'item_base')).toBe(true);
    expect(statRows.some((row) => row.source === 'imbuement')).toBe(false);
  });

  it('should refresh the name of a renamed but unchanged character without adding a snapshot', async () => {
    const { sut, db, mockBaiakGameClient } = await makeSut();

    await sut.execute();

    const { mockParsedCharacter: renamed } = mockParsedCharacterFactory({ name: 'other-name' });
    mockBaiakGameClient.listCharacters.mockResolvedValue([renamed]);
    const result = await sut.execute();

    expect(result).toEqual({ seen: 1, inserted: 0, deduplicated: 1 });
    expect(firstRow(await db.select().from(character)).name).toBe('other-name');
    expect(await db.select().from(characterSnapshot)).toHaveLength(1);
  });

  it('should insert a new snapshot linked to the latest game_snapshot after a gear change', async () => {
    const { sut, db, mockBaiakGameClient } = await makeSut();

    await sut.execute();

    // A newer reference bundle lands between the two captures.
    const inserted = await db
      .insert(gameSnapshot)
      .values({
        bundleUrl: 'https://any-host.example/bundle.js',
        sha256: 'b'.repeat(64),
        fetchedAt: new Date('2026-01-02T00:00:00.000Z'),
        monsterMult: {},
        activeEvents: {},
      })
      .returning({ id: gameSnapshot.id });
    const latestGameSnapshotId = firstRow(inserted).id;

    const { mockParsedCharacter } = mockParsedCharacterFactory();
    const regeared = {
      ...mockParsedCharacter,
      equipment: mockParsedCharacter.equipment.map((piece) =>
        piece.slot === 'helmet' ? { ...piece, itemGameKey: 'amber bow', slot: 'ammo' } : piece,
      ),
    };
    mockBaiakGameClient.listCharacters.mockResolvedValue([regeared]);
    const result = await sut.execute();

    expect(result).toEqual({ seen: 1, inserted: 1, deduplicated: 0 });

    const snapshots = await db.select().from(characterSnapshot).orderBy(desc(characterSnapshot.id));
    expect(snapshots).toHaveLength(2);
    expect(firstRow(snapshots).gameSnapshotId).toBe(latestGameSnapshotId);
  });
});
