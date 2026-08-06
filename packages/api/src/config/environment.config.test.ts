import { validateEnvironment } from './environment.config';

describe('validateEnvironment', () => {
  it('should expose DATABASE_URL when it is set', () => {
    const result = validateEnvironment({ DATABASE_URL: 'postgres://user:pass@localhost:5432/db' });

    expect(result.DATABASE_URL).toBe('postgres://user:pass@localhost:5432/db');
  });

  it('should ignore unrelated environment variables', () => {
    const result = validateEnvironment({
      DATABASE_URL: 'postgres://localhost:5432/db',
      UNRELATED: 'value',
    });

    expect(result.DATABASE_URL).toBe('postgres://localhost:5432/db');
  });

  it('should default WEB_ORIGIN to the Vite dev server origin', () => {
    const result = validateEnvironment({ DATABASE_URL: 'postgres://localhost:5432/db' });

    expect(result.WEB_ORIGIN).toBe('http://localhost:5173');
  });

  it('should expose WEB_ORIGIN when it is set', () => {
    const result = validateEnvironment({
      DATABASE_URL: 'postgres://localhost:5432/db',
      WEB_ORIGIN: 'https://app.example.com',
    });

    expect(result.WEB_ORIGIN).toBe('https://app.example.com');
  });

  it('should throw when WEB_ORIGIN is an empty string', () => {
    expect(() =>
      validateEnvironment({ DATABASE_URL: 'postgres://localhost:5432/db', WEB_ORIGIN: '' }),
    ).toThrow(/WEB_ORIGIN/);
  });

  it('should not expose MEASUREMENTS_ROOT, which no longer exists', () => {
    const result = validateEnvironment({ DATABASE_URL: 'postgres://localhost:5432/db' });

    expect(result).not.toHaveProperty('MEASUREMENTS_ROOT');
  });

  it('should throw when DATABASE_URL is unset', () => {
    expect(() => validateEnvironment({})).toThrow(/DATABASE_URL/);
  });

  it('should throw when DATABASE_URL is an empty string', () => {
    expect(() => validateEnvironment({ DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
  });
});
