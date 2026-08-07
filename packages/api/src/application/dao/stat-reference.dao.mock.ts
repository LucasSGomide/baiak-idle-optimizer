import type { StatReferenceDao } from './stat-reference.dao';

export function mockStatReferenceDaoFactory() {
  const mockStatReferenceDao: jest.Mocked<StatReferenceDao> = {
    findTalentEffects: jest.fn().mockResolvedValue([]),
    findRarityAttributes: jest.fn().mockResolvedValue([]),
    findImbuementEffects: jest.fn().mockResolvedValue([]),
    findItemBaseStats: jest.fn().mockResolvedValue([]),
  };

  return { mockStatReferenceDao };
}
