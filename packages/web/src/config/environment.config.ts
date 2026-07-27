/**
 * The only place in the package allowed to read `import.meta.env` (gotcha #6). Validation runs once
 * at module load, so a missing or malformed variable fails on the first import rather than at the
 * first request.
 */
export interface Environment {
  readonly apiUrl: string;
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
};
