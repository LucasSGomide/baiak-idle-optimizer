import type { CaptureStorage } from './capture.storage';

/** Turns fixture lines into the async iterable `CaptureStorage.readLines` contracts for. */
export async function* mockCaptureLines(lines: string[]): AsyncIterable<string> {
  for (const line of lines) {
    yield line;
  }
}

export function mockCaptureStorageFactory() {
  const mockCaptureStorage: jest.Mocked<CaptureStorage> = {
    store: jest.fn().mockResolvedValue({
      sha256: 'a'.repeat(64),
      path: '/any-capture-root/aaaa.ndjson',
    }),
    readLines: jest.fn().mockReturnValue(mockCaptureLines([])),
  };

  return { mockCaptureStorage };
}
