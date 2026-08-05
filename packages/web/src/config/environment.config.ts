/**
 * The only place in the package allowed to read `import.meta.env` (gotcha #6). Validation runs once
 * at module load, so a missing or malformed variable fails on the first import rather than at the
 * first request.
 */
export interface Environment {
  readonly apiUrl: string;
  /**
   * The game's own asset host, not ours — sprites are referenced, never downloaded (roadmap 46).
   * It is a variable rather than a constant because it is the one URL in the app pointing at a
   * third party, and a moved endpoint should be a config change, not a code change.
   */
  readonly spriteBaseUrl: string;
}

function requireUrl(name: string, value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Invalid environment configuration — ${name} is required`);
  }

  try {
    // Also rejects a trailing-slash-only value; the client joins paths onto this verbatim.
    return new URL(value).origin + new URL(value).pathname.replace(/\/$/, '');
  } catch {
    throw new Error(`Invalid environment configuration — ${name} is not a valid URL: ${value}`);
  }
}

export const environment: Environment = {
  apiUrl: requireUrl('VITE_API_URL', import.meta.env.VITE_API_URL),
  spriteBaseUrl: requireUrl('VITE_SPRITE_BASE_URL', import.meta.env.VITE_SPRITE_BASE_URL),
};
