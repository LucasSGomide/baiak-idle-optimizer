import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOMAIN_ROOT = __dirname;

const FORBIDDEN_IMPORTS = [
  { label: 'a Drizzle schema', pattern: /from\s+['"][^'"]*config\/database\/schemas[^'"]*['"]/ },
  { label: 'drizzle-orm', pattern: /from\s+['"]drizzle-orm[^'"]*['"]/ },
];

function domainSourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) return domainSourceFiles(path);
    if (!entry.name.endsWith('.ts')) return [];

    return [path];
  });
}

describe('domain layer', () => {
  it.each(FORBIDDEN_IMPORTS)('should never import $label (gotcha #3)', ({ pattern }) => {
    const offenders = domainSourceFiles(DOMAIN_ROOT).filter((path) =>
      pattern.test(readFileSync(path, 'utf8')),
    );

    expect(offenders).toEqual([]);
  });
});
