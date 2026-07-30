import type { CapturePort } from './capture.port';

/** Turns fixture lines into the async iterable `CapturePort.readLines` contracts for. */
export async function* mockCaptureLines(lines: string[]): AsyncIterable<string> {
  for (const line of lines) {
    yield line;
  }
}

export function mockCapturePortFactory() {
  const mockCapturePort: jest.Mocked<CapturePort> = {
    store: jest.fn().mockResolvedValue({
      sha256: 'a'.repeat(64),
      path: '/any-capture-root/aaaa.ndjson',
    }),
    readLines: jest.fn().mockReturnValue(mockCaptureLines([])),
    appendTemp: jest.fn().mockResolvedValue(undefined),
    deleteTemp: jest.fn().mockResolvedValue(undefined),
    tempPathFor: jest.fn((uuid: string) => `/any-capture-temp/${uuid}.ndjson`),
    sweepTemp: jest.fn().mockResolvedValue(0),
  };

  return { mockCapturePort };
}
