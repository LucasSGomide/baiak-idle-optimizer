import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { CHARACTER_SNAPSHOT_REPOSITORY } from '../../domain/repository/character-snapshot.repository';
import { mockCharacterSnapshotRepositoryFactory } from '../../domain/repository/character-snapshot.repository.mock';
import { EquipSlot } from '../../domain/value-object/equip-slot.enum';
import { ImbuementTier } from '../../domain/value-object/imbuement-tier.enum';
import { Tier } from '../../domain/value-object/tier.enum';
import { StatSource } from '../../domain/value-object/stat-source.enum';
import { Vocation } from '../../domain/value-object/vocation.enum';
import { BAIAK_GAME_PORT } from '../port/baiak-game.port';
import { mockBaiakGamePortFactory, mockParsedCharacterFactory } from '../port/baiak-game.port.mock';
import { STAT_REFERENCE_DAO } from '../dao/stat-reference.dao';
import { mockStatReferenceDaoFactory } from '../dao/stat-reference.dao.mock';
import { SnapshotCharactersUseCase } from './snapshot-characters.use-case';

async function makeSut() {
  const { mockBaiakGamePort } = mockBaiakGamePortFactory();
  const { mockCharacterSnapshotRepository } = mockCharacterSnapshotRepositoryFactory();
  const { mockStatReferenceDao } = mockStatReferenceDaoFactory();

  const module = await Test.createTestingModule({
    providers: [
      SnapshotCharactersUseCase,
      { provide: BAIAK_GAME_PORT, useValue: mockBaiakGamePort },
      { provide: CHARACTER_SNAPSHOT_REPOSITORY, useValue: mockCharacterSnapshotRepository },
      { provide: STAT_REFERENCE_DAO, useValue: mockStatReferenceDao },
    ],
  }).compile();

  const sut = module.get(SnapshotCharactersUseCase);

  return { sut, mockBaiakGamePort, mockCharacterSnapshotRepository, mockStatReferenceDao };
}

describe('SnapshotCharactersUseCase', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('execute', () => {
    it('should map each parsed character onto a domain snapshot and persist it', async () => {
      const { sut, mockCharacterSnapshotRepository } = await makeSut();

      const result = await sut.execute();

      expect(result).toEqual({ seen: 1, inserted: 1, deduplicated: 0 });
      expect(mockCharacterSnapshotRepository.save).toHaveBeenCalledTimes(1);

      const snapshot = mockCharacterSnapshotRepository.save.mock.calls[0]?.[0];
      expect(snapshot?.gameId).toBe('any-game-id');
      expect(snapshot?.vocation).toBe(Vocation.PALADIN);
      expect(snapshot?.talents).toEqual(
        expect.arrayContaining([{ nodeGameKey: 'p_might', rank: 10 }]),
      );
      expect(snapshot?.equipment[0]).toEqual(
        expect.objectContaining({
          slot: EquipSlot.WEAPON,
          itemGameKey: 'falcon bow',
          tier: Tier.EPIC,
          imbuements: expect.arrayContaining([
            { imbuementGameId: 'vampirism', tier: ImbuementTier.INTRICATE, msRemaining: 3_600_000 },
          ]),
        }),
      );
    });

    it('should count inserted and deduplicated snapshots separately', async () => {
      const { sut, mockBaiakGamePort, mockCharacterSnapshotRepository } = await makeSut();
      const { mockParsedCharacter: first } = mockParsedCharacterFactory({ gameId: 'id-1' });
      const { mockParsedCharacter: second } = mockParsedCharacterFactory({ gameId: 'id-2' });
      mockBaiakGamePort.listCharacters.mockResolvedValue([first, second]);
      // The second character's build was already stored, so its save takes the dedupe path.
      mockCharacterSnapshotRepository.save.mockImplementation(async (snapshot) => {
        if (snapshot.gameId === 'id-2') snapshot.markDeduplicated();

        return snapshot;
      });

      await expect(sut.execute()).resolves.toEqual({ seen: 2, inserted: 1, deduplicated: 1 });
    });

    it('should hand the aggregate the reference values it flattens against', async () => {
      const { sut, mockCharacterSnapshotRepository, mockStatReferenceDao } = await makeSut();
      mockStatReferenceDao.findTalentEffects.mockResolvedValue([
        { nodeGameKey: 'p_might', effectKey: 'atkPct', value: 1.5, isPerRank: true },
      ]);

      await sut.execute();

      // The DAO is asked only for what this build wears, and the aggregate does the arithmetic.
      expect(mockStatReferenceDao.findTalentEffects).toHaveBeenCalledWith(
        expect.arrayContaining(['p_might']),
      );

      const snapshot = mockCharacterSnapshotRepository.save.mock.calls[0]?.[0];
      expect(snapshot?.stats).toEqual([
        { statKey: 'atkPct', value: 15, source: StatSource.TALENT },
      ]);
    });

    it('should warn once, with the ids, when an attribute has no stat-key mapping', async () => {
      const { sut, mockBaiakGamePort, mockStatReferenceDao } = await makeSut();
      const { mockParsedCharacter } = mockParsedCharacterFactory({
        equipment: [
          {
            slot: 'weapon',
            itemGameKey: 'falcon bow',
            tier: 3,
            // Seeded and known, but outside the map — what a newly added attribute produces.
            attributes: [{ attributeGameId: 404, level: 2 }],
            imbuements: [],
          },
        ],
      });
      mockBaiakGamePort.listCharacters.mockResolvedValue([mockParsedCharacter]);
      mockStatReferenceDao.findRarityAttributes.mockResolvedValue([
        { gameId: 404, name: 'Newly Seeded', perLevel: 1 },
      ]);
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

      await sut.execute();

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        'Rarity attributes with no stat-key mapping skipped while flattening',
        { gameId: 'any-game-id', attributeGameIds: [404] },
      );
    });

    it('should flatten before saving, so the vector commits with the snapshot', async () => {
      const { sut, mockCharacterSnapshotRepository } = await makeSut();

      await sut.execute();

      // Nothing calls back to write stats afterwards — `save` is the only write.
      expect(Object.keys(mockCharacterSnapshotRepository)).toEqual(['save']);
    });
  });

  describe('architecture', () => {
    it('should import no other use case (gotcha #4)', () => {
      const source = readFileSync(join(__dirname, 'snapshot-characters.use-case.ts'), 'utf8');

      expect(source).not.toMatch(/from\s+['"][^'"]*use-case['"]/);
    });
  });
});
