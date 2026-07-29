import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, apiFetch } from './client';

/**
 * Replaces `fetch` outright rather than going through MSW: what is under test is the request this
 * module builds, and the only way to read that is to catch the arguments.
 */
function stubFetch(response: Response) {
  const mockFetch = vi.fn().mockResolvedValue(response);
  globalThis.fetch = mockFetch as unknown as typeof globalThis.fetch;

  return mockFetch;
}

function initOf(mockFetch: ReturnType<typeof stubFetch>): RequestInit {
  return (mockFetch.mock.calls[0]?.[1] ?? {}) as RequestInit;
}

function headerOf(mockFetch: ReturnType<typeof stubFetch>, name: string): string | undefined {
  return (initOf(mockFetch).headers as Record<string, string> | undefined)?.[name];
}

describe('apiFetch', () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it('sends no content-type on a request with no body', async () => {
    const mockFetch = stubFetch(Response.json({ seen: 1 }));

    await apiFetch({ url: '/characters/snapshot', method: 'POST' });

    // Fastify answers `Content-Type: application/json` with nothing after it with a 400 —
    // "Body cannot be empty when content-type is set to 'application/json'".
    expect(headerOf(mockFetch, 'Content-Type')).toBeUndefined();
    expect(initOf(mockFetch).body).toBeUndefined();
  });

  it('declares the content type on a request that carries a body', async () => {
    const mockFetch = stubFetch(Response.json({}));

    await apiFetch({ url: '/anything', method: 'POST', data: { any: 'payload' } });

    expect(headerOf(mockFetch, 'Content-Type')).toBe('application/json');
    expect(initOf(mockFetch).body).toBe('{"any":"payload"}');
  });

  it('throws an ApiError carrying the status, so a caller can tell 401 from 502', async () => {
    stubFetch(Response.json({ message: 'nope' }, { status: 401 }));

    await expect(apiFetch({ url: '/characters/snapshot', method: 'POST' })).rejects.toThrow(
      expect.objectContaining({ name: 'ApiError', status: 401 }) as Error,
    );
  });

  it('returns the parsed body on success', async () => {
    stubFetch(Response.json({ seen: 4, inserted: 3, deduplicated: 1 }));

    await expect(apiFetch({ url: '/characters/snapshot', method: 'POST' })).resolves.toEqual({
      seen: 4,
      inserted: 3,
      deduplicated: 1,
    });
  });

  it('is an Error, so anything catching one still works', async () => {
    expect(new ApiError(502, 'boom')).toBeInstanceOf(Error);
  });
});
