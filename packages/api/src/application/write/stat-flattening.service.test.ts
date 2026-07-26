import { Test } from '@nestjs/testing';

import { mockCharacterSnapshotAggregateFactory } from '../../domain/aggregate/character-snapshot.aggregate.mock';
import {
  CHARACTER_SNAPSHOT_REPOSITORY,
  type SnapshotStatRowType,
} from '../../domain/repository/character-snapshot.repository';
import { mockCharacterSnapshotRepositoryFactory } from '../../domain/repository/character-snapshot.repository.mock';
import { StatSource } from '../../domain/value-object/stat-source.enum';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { mockStatReferenceDaoFactory } from '../dao/stat-reference.dao.mock';
import { StatFlatteningService } from './stat-flattening.service';

const MOCK_SNAPSHOT_ID = 7;

async function makeSut() {
  const { mockStatReferenceDao } = mockStatReferenceDaoFactory();
  const { mockCharacterSnapshotRepository } = mockCharacterSnapshotRepositoryFactory();

  const module = await Test.createTestingModule({
    providers: [
      StatFlatteningService,
      { provide: STAT_REFERENCE_DAO, useValue: mockStatReferenceDao },
      { provide: CHARACTER_SNAPSHOT_REPOSITORY, useValue: mockCharacterSnapshotRepository },
    ],
  }).compile();

  const sut = module.get(StatFlatteningService);

  const { mockCharacterSnapshot } = mockCharacterSnapshotAggregateFactory();

  return { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot };
}

async function flattenedRows(
  sut: StatFlatteningService,
  mockCharacterSnapshotRepository: ReturnType<
    typeof mockCharacterSnapshotRepositoryFactory
  >['mockCharacterSnapshotRepository'],
  snapshot: Parameters<StatFlatteningService['flatten']>[0],
): Promise<SnapshotStatRowType[]> {
  await sut.flatten(snapshot, MOCK_SNAPSHOT_ID);

  expect(mockCharacterSnapshotRepository.replaceStats).toHaveBeenCalledTimes(1);
  expect(mockCharacterSnapshotRepository.replaceStats).toHaveBeenCalledWith(
    MOCK_SNAPSHOT_ID,
    expect.any(Array),
  );

  return mockCharacterSnapshotRepository.replaceStats.mock.calls[0]?.[1] ?? [];
}

describe('StatFlatteningService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('flatten', () => {
    it('should contribute value × rank for per-rank effects and the value once for notables', async () => {
      const { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot } =
        await makeSut();
      // The mock aggregate holds p_might at rank 10 and p_aim at rank 5.
      mockStatReferenceDao.findTalentEffects.mockResolvedValue([
        { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
        { nodeGameKey: 'p_aim', effectKey: 'critChance', value: 8, isPerRank: false },
      ]);

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      expect(rows).toContainEqual({ statKey: 'atkPct', source: StatSource.TALENT, value: 15 });
      expect(rows).toContainEqual({ statKey: 'critChance', source: StatSource.TALENT, value: 8 });
    });

    it('should expand absorb_all and dmg_all into seven per-element rows each', async () => {
      const { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot } =
        await makeSut();
      mockStatReferenceDao.findTalentEffects.mockResolvedValue([
        { nodeGameKey: 'p_aim', effectKey: 'absorb_all', value: 2, isPerRank: false },
        { nodeGameKey: 'p_aim', effectKey: 'dmg_all', value: 3, isPerRank: false },
      ]);

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      const absorbRows = rows.filter((row) => row.statKey.startsWith('absorb_'));
      const dmgRows = rows.filter((row) => row.statKey.startsWith('dmg_'));
      expect(absorbRows).toHaveLength(7);
      expect(dmgRows).toHaveLength(7);
      expect(absorbRows).toContainEqual({
        statKey: 'absorb_physical',
        source: StatSource.TALENT,
        value: 2,
      });
      expect(dmgRows).toContainEqual({ statKey: 'dmg_death', source: StatSource.TALENT, value: 3 });
    });

    it('should contribute per_level × level for rolled attributes with source rarity_attr', async () => {
      const { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot } =
        await makeSut();
      // The mock aggregate's weapon rolls attribute 5 at level 3 and attribute 18 at level 2.
      mockStatReferenceDao.findRarityAttributes.mockResolvedValue([
        { gameId: 5, name: 'Crit Chance', perLevel: 0.35 },
        { gameId: 18, name: 'Attack Speed', perLevel: 0.5 },
      ]);

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      expect(rows).toContainEqual({
        statKey: 'critChance',
        source: StatSource.RARITY_ATTR,
        value: 0.35 * 3,
      });
      expect(rows).toContainEqual({
        statKey: 'attackSpeed',
        source: StatSource.RARITY_ATTR,
        value: 1,
      });
    });

    it('should contribute item base stats with source item_base', async () => {
      const { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot } =
        await makeSut();
      mockStatReferenceDao.findItemBaseStats.mockResolvedValue([
        { itemGameKey: 'falcon bow', statKey: 'atk', value: 48 },
        { itemGameKey: 'falcon bow', statKey: 'skills.distance', value: 3 },
      ]);

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      expect(rows).toContainEqual({ statKey: 'atk', source: StatSource.ITEM_BASE, value: 48 });
      expect(rows).toContainEqual({
        statKey: 'skills.distance',
        source: StatSource.ITEM_BASE,
        value: 3,
      });
    });

    it('should produce no imbuement-sourced rows for a snapshot with imbuements, without failing', async () => {
      const { sut, mockCharacterSnapshotRepository, mockCharacterSnapshot } = await makeSut();
      // The mock aggregate's weapon carries two applied imbuements.
      expect(mockCharacterSnapshot.equipment.some((piece) => piece.imbuements.length > 0)).toBe(
        true,
      );

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      expect(rows.filter((row) => row.source === StatSource.IMBUEMENT)).toEqual([]);
    });

    it('should keep the same stat key from two sources as two rows', async () => {
      const { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot } =
        await makeSut();
      mockStatReferenceDao.findTalentEffects.mockResolvedValue([
        { nodeGameKey: 'p_aim', effectKey: 'critChance', value: 4, isPerRank: false },
      ]);
      mockStatReferenceDao.findRarityAttributes.mockResolvedValue([
        { gameId: 5, name: 'Crit Chance', perLevel: 0.35 },
        { gameId: 18, name: 'Attack Speed', perLevel: 0.5 },
      ]);

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      const critRows = rows.filter((row) => row.statKey.toLowerCase().includes('critchance'));
      expect(critRows).toEqual(
        expect.arrayContaining([
          { statKey: 'critChance', source: StatSource.TALENT, value: 4 },
          { statKey: 'critChance', source: StatSource.RARITY_ATTR, value: 0.35 * 3 },
        ]),
      );
      expect(critRows).toHaveLength(2);
    });

    it('should sum repeated contributions into one row per stat key and source', async () => {
      const { sut, mockStatReferenceDao, mockCharacterSnapshotRepository, mockCharacterSnapshot } =
        await makeSut();
      mockStatReferenceDao.findTalentEffects.mockResolvedValue([
        { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
        { nodeGameKey: 'p_aim', effectKey: 'atkPct', value: 1, isPerRank: true },
      ]);

      const rows = await flattenedRows(sut, mockCharacterSnapshotRepository, mockCharacterSnapshot);

      expect(rows.filter((row) => row.statKey === 'atkPct')).toEqual([
        { statKey: 'atkPct', source: StatSource.TALENT, value: 1.5 * 10 + 1 * 5 },
      ]);
    });
  });
});
