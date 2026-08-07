import type { CaptureRepository } from './capture.repository';

export const mockSaveCaptureResult = {
  captureId: 1,
  waveCount: 0,
  combatEventCount: 0,
  memberCount: 0,
  castCount: 0,
  attackTickCount: 0,
  yieldCount: 0,
  levelupCount: 0,
};

export function mockCaptureRepositoryFactory() {
  const mockCaptureRepository: jest.Mocked<CaptureRepository> = {
    findBySha256: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue(mockSaveCaptureResult),
    reload: jest.fn().mockResolvedValue(mockSaveCaptureResult),
    rename: jest.fn().mockResolvedValue(true),
    deleteBySha256: jest.fn().mockResolvedValue(true),
  };

  return { mockCaptureRepository };
}
