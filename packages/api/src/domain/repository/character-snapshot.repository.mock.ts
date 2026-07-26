import type { CharacterSnapshotRepository } from './character-snapshot.repository';

export function mockCharacterSnapshotRepositoryFactory() {
  const mockCharacterSnapshotRepository: jest.Mocked<CharacterSnapshotRepository> = {
    save: jest.fn().mockResolvedValue({ characterId: 1, snapshotId: 1, deduplicated: false }),
    replaceStats: jest.fn().mockResolvedValue(undefined),
  };

  return { mockCharacterSnapshotRepository };
}
