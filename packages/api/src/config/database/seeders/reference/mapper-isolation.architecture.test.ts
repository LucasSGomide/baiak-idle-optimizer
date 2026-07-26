import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The ingest mappers are pure: they turn a parsed source entry into plain values and know nothing
 * about the tables those values land in (gotcha #3).
 *
 * `enums.schema.ts` is the deliberate exception. It declares no table — it is the shared enum
 * vocabulary, declared exactly once so every table and every DTO reuse it (gotcha #2). Re-declaring
 * the element or vocation lists inside a mapper is the duplication that gotcha exists to prevent.
 */
const FORBIDDEN_IMPORTS = [
  {
    label: 'a Drizzle table schema',
    pattern: /from\s+['"][^'"]*schemas\/(?!enums\.schema)[^'"]*\.schema['"]/,
  },
  { label: 'drizzle-orm', pattern: /from\s+['"]drizzle-orm[^'"]*['"]/ },
];

function mapperFiles(): string[] {
  return readdirSync(__dirname)
    .filter((name) => name.endsWith('.mapper.ts'))
    .map((name) => join(__dirname, name));
}

describe('reference ingest mappers', () => {
  it('should have at least one mapper to check', () => {
    expect(mapperFiles().length).toBeGreaterThan(0);
  });

  it.each(FORBIDDEN_IMPORTS)('should never import $label (gotcha #3)', ({ pattern }) => {
    const offenders = mapperFiles().filter((path) => pattern.test(readFileSync(path, 'utf8')));

    expect(offenders).toEqual([]);
  });
});
