import type { CaptureRepository } from './capture.repository';

export function mockCaptureRepositoryFactory() {
  const mockCaptureRepository: jest.Mocked<CaptureRepository> = {
    findIdBySha256: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue({ captureId: 1, waveCount: 0 }),
    saveCombatEvents: jest.fn().mockResolvedValue(0),
  };

  return { mockCaptureRepository };
}
