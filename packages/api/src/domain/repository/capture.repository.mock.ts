import type { CaptureRepository } from './capture.repository';

export function mockCaptureRepositoryFactory() {
  const mockCaptureRepository: jest.Mocked<CaptureRepository> = {
    findIdBySha256: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue({ captureId: 1, waveCount: 0 }),
    saveCombatEvents: jest.fn().mockResolvedValue(0),
    linkSnapshots: jest.fn().mockResolvedValue(undefined),
    saveMembers: jest.fn().mockResolvedValue(0),
    saveFxEvents: jest.fn().mockResolvedValue({
      castCount: 0,
      attackTickCount: 0,
      yieldCount: 0,
      levelupCount: 0,
    }),
  };

  return { mockCaptureRepository };
}
