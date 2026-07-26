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

  it('should throw when DATABASE_URL is unset', () => {
    expect(() => validateEnvironment({})).toThrow(/DATABASE_URL/);
  });

  it('should throw when DATABASE_URL is an empty string', () => {
    expect(() => validateEnvironment({ DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
  });
});
