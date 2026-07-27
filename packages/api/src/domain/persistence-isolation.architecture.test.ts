import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOMAIN_ROOT = __dirname;
const MAPPER_ROOT = join(__dirname, '..', 'infrastructure');

const FORBIDDEN_IMPORTS = [
  { label: 'a Drizzle schema', pattern: /from\s+['"][^'"]*config\/database\/schemas[^'"]*['"]/ },
  { label: 'drizzle-orm', pattern: /from\s+['"]drizzle-orm[^'"]*['"]/ },
];

function sourceFiles(directory: string, keep: (name: string) => boolean): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) return sourceFiles(path, keep);
    if (!entry.name.endsWith('.ts')) return [];
    if (!keep(entry.name)) return [];

    return [path];
  });
}

describe('domain layer', () => {
  it.each(FORBIDDEN_IMPORTS)('should never import $label (gotcha #3)', ({ pattern }) => {
    const offenders = sourceFiles(DOMAIN_ROOT, () => true).filter((path) =>
      pattern.test(readFileSync(path, 'utf8')),
    );

    expect(offenders).toEqual([]);
  });
});

/**
 * A **value** import of a Drizzle schema into a mapper means the mapper holds the table object at
 * runtime — i.e. it is building queries, which is the repository's job. Type-only imports are fine
 * and deliberate: `character-snapshot.mapper.ts` uses `$inferInsert` to keep its row values checked
 * against the real table without any runtime coupling.
 *
 * Mappers live in `infrastructure/`, where schema imports are legal, so oxlint cannot draw this
 * line — hence the test.
 */
const RUNTIME_SCHEMA_IMPORT =
  /^import\s+(?!type\b)[^;]*from\s+['"][^'"]*config\/database\/schemas/m;

describe('persistence mappers', () => {
  it('should never import a Drizzle schema at runtime (gotcha #3)', () => {
    const mappers = sourceFiles(MAPPER_ROOT, (name) => name.endsWith('.mapper.ts'));

    expect(mappers.length).toBeGreaterThan(0);
    expect(
      mappers.filter((path) => RUNTIME_SCHEMA_IMPORT.test(readFileSync(path, 'utf8'))),
    ).toEqual([]);
  });
});
