import type { Capture } from '../aggregate/capture.aggregate';
import type { CaptureRepository } from './capture.repository';

/** The id a saved capture comes back carrying, unless a test assigns its own. */
export const MOCK_SAVED_CAPTURE_ID = 1;

/**
 * `save` and `reload` hand back the aggregate they were given, carrying an id — exactly what the
 * Drizzle implementation does. A caller counting rows counts what it built, so a test asserting on
 * those counts is asserting on the real aggregate rather than on numbers the mock invented.
 */
export function mockCaptureRepositoryFactory() {
  const persisted = async (capture: Capture): Promise<Capture> => {
    capture.assignId(MOCK_SAVED_CAPTURE_ID);

    return capture;
  };

  const mockCaptureRepository: jest.Mocked<CaptureRepository> = {
    findBySha256: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockImplementation(persisted),
    reload: jest.fn().mockImplementation(persisted),
    rename: jest.fn().mockResolvedValue({ id: MOCK_SAVED_CAPTURE_ID }),
    deleteBySha256: jest.fn().mockResolvedValue({ id: MOCK_SAVED_CAPTURE_ID }),
  };

  return { mockCaptureRepository };
}
