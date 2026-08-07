import type { CharacterSnapshot } from '../aggregate/character-snapshot.aggregate';
import type { CharacterSnapshotRepository } from './character-snapshot.repository';

export function mockCharacterSnapshotRepositoryFactory() {
  const mockCharacterSnapshotRepository: jest.Mocked<CharacterSnapshotRepository> = {
    // Hands back the aggregate it was given, exactly as the Drizzle implementation does.
    save: jest.fn().mockImplementation(async (snapshot: CharacterSnapshot) => snapshot),
  };

  return { mockCharacterSnapshotRepository };
}
