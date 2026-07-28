import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOMAIN_ROOT = __dirname;
const MAPPER_ROOT = join(__dirname, '..', 'infrastructure');
const REPOSITORY_ROOT = join(__dirname, 'repository');
const DAO_ROOT = join(__dirname, '..', 'application', 'dao');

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

/**
 * The repository / DAO standard, made mechanical.
 *
 * A repository is the **write** side and its whole API is the aggregate: a method takes aggregates
 * and value objects, never a surrogate id, and never hands back a read model. A DAO is the **read**
 * side and owes no aggregate: it returns `*ReadModel` shapes only. Surrogate ids are legal *inputs*
 * to a DAO — `findReport(captureId)` is exactly what the read side is for.
 *
 * Neither rule is drawable by oxlint: both are about method signatures inside a layer whose imports
 * are already legal. The fix for a failure is always moving the method, never adding an exemption.
 */
const STANDARD =
  'repository / DAO standard: a repository takes and returns aggregates and value objects; a DAO returns read models';

interface MethodType {
  name: string;
  params: string;
  returns: string;
}

/**
 * The method signatures of every `export interface` in a source file. Deliberately a regex rather
 * than the TypeScript compiler API: the shapes here are hand-written one-line declarations, and a
 * parse that cannot read them is itself a smell worth failing on.
 */
function interfaceMethods(source: string): MethodType[] {
  return [...source.matchAll(/export interface \w+ \{([\s\S]*?)\n\}/g)].flatMap(([, body = '']) =>
    [...body.matchAll(/^ {2}(\w+)\(([^)]*)\):\s*([^;]+);/gm)].map(
      ([, name = '', params = '', returns = '']) => ({ name, params, returns: returns.trim() }),
    ),
  );
}

/** `captureId: number`, `snapshotId: number`, `id: number` — a row's primary key, in any disguise. */
function surrogateIdParams(params: string): string[] {
  return [...params.matchAll(/(\w+)\s*:\s*number(?!\[)/g)]
    .map(([, name = '']) => name)
    .filter((name) => name === 'id' || /Id$/.test(name));
}

function repositoryViolations(file: string, source: string): string[] {
  return interfaceMethods(source).flatMap((method) => {
    const offences: string[] = [];
    const ids = surrogateIdParams(method.params);

    if (ids.length > 0) {
      offences.push(
        `${file} — ${method.name}() takes the surrogate id ${ids.join(', ')}. ${STANDARD}. Move the method or take the aggregate.`,
      );
    }

    if (/ReadModel/.test(method.returns)) {
      offences.push(
        `${file} — ${method.name}() returns ${method.returns}, a read model. ${STANDARD}. That read belongs on a DAO.`,
      );
    }

    return offences;
  });
}

function daoViolations(file: string, source: string, domainTypes: string[]): string[] {
  return interfaceMethods(source).flatMap((method) => {
    const named = domainTypes.filter((type) => new RegExp(`\\b${type}\\b`).test(method.returns));

    if (named.length === 0) return [];

    return [
      `${file} — ${method.name}() returns the domain type ${named.join(', ')}. ${STANDARD}. A DAO returns a *ReadModel; rebuilding an aggregate is the repository's job.`,
    ];
  });
}

/** Every exported aggregate and entity class name — what a DAO must never hand back. */
function domainClassNames(): string[] {
  return ['aggregate', 'entity'].flatMap((folder) =>
    sourceFiles(
      join(DOMAIN_ROOT, folder),
      (name) => !name.includes('.test.') && !name.includes('.mock.'),
    ).flatMap((path) =>
      [...readFileSync(path, 'utf8').matchAll(/^export class (\w+)/gm)].map(
        ([, name = '']) => name,
      ),
    ),
  );
}

describe('the repository / DAO standard', () => {
  const repositories = sourceFiles(REPOSITORY_ROOT, (name) => name.endsWith('.repository.ts'));
  const daos = sourceFiles(DAO_ROOT, (name) => name.endsWith('.dao.ts'));

  describe('as it is enforced', () => {
    it('should fail a repository method whose signature takes a surrogate id', () => {
      const offending = `export interface CaptureRepository {
  saveCombatEvents(captureId: number, events: AttributedCombatEventType[]): Promise<number>;
}`;

      const [violation] = repositoryViolations('capture.repository.ts', offending);

      expect(violation).toContain('saveCombatEvents() takes the surrogate id captureId');
      expect(violation).toContain(STANDARD);
      expect(violation).toContain('capture.repository.ts');
    });

    it('should fail a repository method returning a read model', () => {
      const offending = `export interface CaptureRepository {
  listCaptures(): Promise<CaptureListItemReadModel[]>;
}`;

      const [violation] = repositoryViolations('capture.repository.ts', offending);

      expect(violation).toContain('listCaptures() returns');
      expect(violation).toContain('read model');
      expect(violation).toContain(STANDARD);
    });

    it('should fail a DAO method returning an aggregate or entity type', () => {
      const offending = `export interface CaptureDao {
  findCapture(captureId: number): Promise<Capture | undefined>;
}`;

      const [violation] = daoViolations('capture.dao.ts', offending, ['Capture', 'Wave']);

      expect(violation).toContain('findCapture() returns the domain type Capture');
      expect(violation).toContain(STANDARD);
      expect(violation).toContain('capture.dao.ts');
    });

    it('should allow a DAO to take a surrogate id — that is what the read side is for', () => {
      const legal = `export interface CaptureReportDao {
  findReport(captureId: number): Promise<CaptureReportReadModel | undefined>;
}`;

      expect(daoViolations('capture-report.dao.ts', legal, ['Capture'])).toEqual([]);
    });
  });

  describe('as the code stands', () => {
    it('should hold for every domain repository', () => {
      expect(repositories.length).toBeGreaterThan(0);
      expect(
        repositories.flatMap((path) => repositoryViolations(path, readFileSync(path, 'utf8'))),
      ).toEqual([]);
    });

    it('should hold for every DAO', () => {
      const domainTypes = domainClassNames();

      expect(daos.length).toBeGreaterThan(0);
      expect(domainTypes.length).toBeGreaterThan(0);
      expect(
        daos.flatMap((path) => daoViolations(path, readFileSync(path, 'utf8'), domainTypes)),
      ).toEqual([]);
    });

    it('should find the method signatures it is checking, rather than passing vacuously', () => {
      const parsed = (paths: string[]) =>
        paths.flatMap((path) =>
          interfaceMethods(readFileSync(path, 'utf8')).map((method) => method.name),
        );

      // If the parse silently stops matching, every assertion above passes on an empty list.
      expect(parsed(repositories)).toEqual(expect.arrayContaining(['save', 'findBySha256']));
      expect(parsed(daos)).toEqual(
        expect.arrayContaining(['listCaptures', 'findReport', 'listPartyMembers']),
      );
      expect(domainClassNames()).toEqual(expect.arrayContaining(['Capture', 'Wave', 'Roster']));
    });
  });
});
