import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The module validates at import time, so every case has to import it fresh — `vi.resetModules()`
 * between them, and a dynamic `import()` inside the test rather than at the top of the file.
 */
async function loadEnvironment() {
  vi.resetModules();
  return (await import('./environment.config')).environment;
}

describe('environment', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('exposes both URLs when they are set', async () => {
    const environment = await loadEnvironment();

    expect(environment.apiUrl).toBe('http://localhost:3000');
    expect(environment.spriteBaseUrl).toBe('https://baiakidle.com/api/things');
  });

  it('refuses to load when VITE_SPRITE_BASE_URL is missing', async () => {
    vi.stubEnv('VITE_SPRITE_BASE_URL', '');

    await expect(loadEnvironment()).rejects.toThrow(
      'Invalid environment configuration — VITE_SPRITE_BASE_URL is required',
    );
  });

  it('refuses to load when VITE_SPRITE_BASE_URL is not a URL', async () => {
    vi.stubEnv('VITE_SPRITE_BASE_URL', 'baiakidle.com/api/things');

    await expect(loadEnvironment()).rejects.toThrow(
      'Invalid environment configuration — VITE_SPRITE_BASE_URL is not a valid URL',
    );
  });

  it('strips a trailing slash, so a path joined onto it is not doubled', async () => {
    vi.stubEnv('VITE_SPRITE_BASE_URL', 'https://baiakidle.com/api/things/');

    const environment = await loadEnvironment();

    expect(environment.spriteBaseUrl).toBe('https://baiakidle.com/api/things');
  });
});
