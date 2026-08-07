import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOMAIN_ROOT = __dirname;
const MAPPER_ROOT = join(__dirname, '..', 'infrastructure');
const REPOSITORY_ROOT = join(__dirname, 'repository');
const DAO_ROOT = join(__dirname, '..', 'application', 'dao');
const PORT_ROOT = join(__dirname, '..', 'application', 'port');
const ADAPTER_ROOT = join(__dirname, '..', 'infrastructure', 'adapter');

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

/** `{ id: number }` — the one non-domain shape a write may hand back (roadmap 51). */
const ID_HANDLE = /^\{\s*id:\s*number;?\s*\}$/;

/**
 * Every shape a repository method may return, and nothing else.
 *
 * **Deny by default.** This replaced an allowlist of two offences — a surrogate-id param and a
 * `/ReadModel/` return — under which a `boolean` was not checked at all and `SaveCaptureResultType`
 * escaped on its name alone. Eight row counts crossed the boundary for months because the guard was
 * looking for a suffix rather than for a shape (roadmap 51).
 */
function isAllowedReturn(returns: string, domainTypes: string[]): boolean {
  const inner = returns.replace(/^Promise<([\s\S]*)>$/, '$1').trim();

  return inner.split('|').every((part) => {
    const each = part.trim();

    if (each === 'void' || each === 'undefined') return true;
    if (ID_HANDLE.test(each)) return true;

    return domainTypes.includes(each.replace(/\[\]$/, ''));
  });
}

function repositoryViolations(file: string, source: string, domainTypes: string[]): string[] {
  return interfaceMethods(source).flatMap((method) => {
    const offences: string[] = [];
    const ids = surrogateIdParams(method.params);

    if (ids.length > 0) {
      offences.push(
        `${file} — ${method.name}() takes the surrogate id ${ids.join(', ')}. ${STANDARD}. Move the method or take the aggregate.`,
      );
    }

    if (!isAllowedReturn(method.returns, domainTypes)) {
      offences.push(
        `${file} — ${method.name}() returns ${method.returns}. ${STANDARD}. A repository returns void, a domain class, an array of one, { id }, or those with undefined — anything else belongs on a DAO.`,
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

/**
 * What a repository is allowed to hand back: aggregates, entities and value objects.
 *
 * Wider than {@link domainClassNames} on purpose — that one answers "did a DAO leak a domain
 * type", where value objects are not the question. The standard's own wording is "aggregates and
 * value objects", so the return check has to know about both.
 */
function domainReturnTypes(): string[] {
  return ['aggregate', 'entity', 'value-object'].flatMap((folder) =>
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

      const [violation] = repositoryViolations('capture.repository.ts', offending, ['Capture']);

      expect(violation).toContain('saveCombatEvents() takes the surrogate id captureId');
      expect(violation).toContain(STANDARD);
      expect(violation).toContain('capture.repository.ts');
    });

    it('should fail a repository method returning a read model', () => {
      const offending = `export interface CaptureRepository {
  listCaptures(): Promise<CaptureListItemReadModel[]>;
}`;

      const [violation] = repositoryViolations('capture.repository.ts', offending, ['Capture']);

      expect(violation).toContain('listCaptures() returns');
      expect(violation).toContain('read model');
      expect(violation).toContain(STANDARD);
    });

    /**
     * The shape the old predicate let through: not a `*ReadModel`, so it was never looked at.
     * `rename()` and `deleteBySha256()` both returned one for months (roadmap 51).
     */
    it('should fail a repository method returning boolean', () => {
      const offending = `export interface CaptureRepository {
  rename(fileSha256: string, name: string | null): Promise<boolean>;
}`;

      const [violation] = repositoryViolations('capture.repository.ts', offending, ['Capture']);

      expect(violation).toContain('rename() returns Promise<boolean>');
      expect(violation).toContain(STANDARD);
    });

    /**
     * The other shape it let through, and the reason the predicate denies by default: a bespoke
     * tally escapes a name-based check simply by not being called `*ReadModel`.
     */
    it('should fail a repository method returning an unrecognised bespoke type', () => {
      const offending = `export interface CaptureRepository {
  save(capture: Capture): Promise<SaveCaptureResultType>;
}`;

      const [violation] = repositoryViolations('capture.repository.ts', offending, ['Capture']);

      expect(violation).toContain('save() returns Promise<SaveCaptureResultType>');
      expect(violation).toContain(STANDARD);
    });

    it.each([
      'Promise<void>',
      'void',
      'Promise<Capture>',
      'Promise<Capture[]>',
      'Promise<Capture | undefined>',
      'Promise<{ id: number }>',
      'Promise<{ id: number } | undefined>',
    ])('should allow a repository method returning %s', (returns: string) => {
      const legal = `export interface CaptureRepository {
  doIt(capture: Capture): ${returns};
}`;

      expect(repositoryViolations('capture.repository.ts', legal, ['Capture'])).toEqual([]);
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
        repositories.flatMap((path) =>
          repositoryViolations(path, readFileSync(path, 'utf8'), domainReturnTypes()),
        ),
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
      // The return check is only as real as the returns it actually parsed.
      expect(
        repositories.flatMap((path) =>
          interfaceMethods(readFileSync(path, 'utf8')).map((method) => method.returns),
        ),
      ).toEqual(expect.arrayContaining(['Promise<Capture>', 'Promise<{ id: number }>']));
      expect(parsed(daos)).toEqual(
        expect.arrayContaining(['listCaptures', 'findReport', 'listPartyMembers']),
      );
      expect(domainClassNames()).toEqual(expect.arrayContaining(['Capture', 'Wave', 'Roster']));
    });
  });
});

/**
 * Lookups are `find*` and always nullable, and absence is `undefined` (naming.md).
 *
 * Only the **interfaces** are checked: they are the contract, and the implementations that satisfy
 * them cannot drift from a signature without failing the typecheck. `| null` *inside* a read model
 * stays legal — a column that is genuinely NULL is a value, not an absent lookup.
 */
const LOOKUP_STANDARD =
  'naming.md: lookups are find*, never get*, and absence is undefined, never null';

function lookupViolations(file: string, source: string): string[] {
  return interfaceMethods(source).flatMap((method) => {
    const offences: string[] = [];

    if (/^get[A-Z]/.test(method.name)) {
      offences.push(
        `${file} — ${method.name}() starts with get. ${LOOKUP_STANDARD}. Rename it to find${method.name.slice(3)}.`,
      );
    }

    if (/\|\s*null\b/.test(method.returns)) {
      offences.push(
        `${file} — ${method.name}() returns ${method.returns}. ${LOOKUP_STANDARD}. Return undefined for a row that is not there.`,
      );
    }

    return offences;
  });
}

describe('the lookup standard', () => {
  const contracts = [
    ...sourceFiles(REPOSITORY_ROOT, (name) => name.endsWith('.repository.ts')),
    ...sourceFiles(DAO_ROOT, (name) => name.endsWith('.dao.ts')),
    ...sourceFiles(PORT_ROOT, (name) => name.endsWith('.port.ts')),
  ];

  describe('as it is enforced', () => {
    it('should fail a method named get*', () => {
      const offending = `export interface CaptureReportDao {
  getReport(captureId: number): Promise<CaptureReportReadModel | undefined>;
}`;

      const [violation] = lookupViolations('capture-report.dao.ts', offending);

      expect(violation).toContain('getReport() starts with get');
      expect(violation).toContain('Rename it to findReport');
      expect(violation).toContain(LOOKUP_STANDARD);
    });

    it('should fail a method returning | null', () => {
      const offending = `export interface CaptureRepository {
  findBySha256(sha256: string): Promise<Capture | null>;
}`;

      const [violation] = lookupViolations('capture.repository.ts', offending);

      expect(violation).toContain('findBySha256() returns');
      expect(violation).toContain(LOOKUP_STANDARD);
    });

    it('should allow find* returning undefined, and list* returning an array', () => {
      const legal = `export interface CaptureRepository {
  findBySha256(sha256: string): Promise<Capture | undefined>;
  listCaptures(): Promise<CaptureListItemReadModel[]>;
}`;

      expect(lookupViolations('capture.repository.ts', legal)).toEqual([]);
    });
  });

  describe('as the code stands', () => {
    it('should hold for every repository, DAO and port', () => {
      expect(contracts.length).toBeGreaterThan(0);
      expect(
        contracts.flatMap((path) => lookupViolations(path, readFileSync(path, 'utf8'))),
      ).toEqual([]);
    });
  });
});

/**
 * Ports and adapters come in pairs (naming.md). A port with no adapter is a contract nothing
 * satisfies; an adapter with no port is an implementation nothing depends on — and both are how the
 * `.client.ts` / `.storage.ts` split grew in the first place.
 *
 * Repositories and DAOs are deliberately exempt: they keep their own role suffixes.
 */
const PAIRING_STANDARD = 'naming.md: every x.port.ts is implemented by an x.<tech>.adapter.ts';

function baseName(file: string, suffix: string): string {
  const name = file.split('/').at(-1) ?? '';

  return name.slice(0, name.length - suffix.length).replace(/\.[^.]+$/, '');
}

function pairingViolations(ports: string[], adapters: string[]): string[] {
  const adapterBases = adapters.map((path) => baseName(path, '.adapter.ts'));
  const portBases = ports.map((path) => baseName(path, '.port.ts'));

  return [
    ...ports
      .filter((path) => !adapterBases.includes(baseName(path, '.port.ts')))
      .map((path) => `${path} — no matching *.adapter.ts. ${PAIRING_STANDARD}.`),
    ...adapters
      .filter((path) => !portBases.includes(baseName(path, '.adapter.ts')))
      .map((path) => `${path} — no matching *.port.ts. ${PAIRING_STANDARD}.`),
  ];
}

describe('the port / adapter pairing', () => {
  const isSource = (name: string) => !name.includes('.test.') && !name.includes('.mock.');
  const ports = sourceFiles(PORT_ROOT, (name) => name.endsWith('.port.ts') && isSource(name));
  const adapters = sourceFiles(
    ADAPTER_ROOT,
    (name) => name.endsWith('.adapter.ts') && isSource(name),
  );

  describe('as it is enforced', () => {
    it('should fail a port with no adapter', () => {
      const [violation] = pairingViolations(['application/port/capture.port.ts'], []);

      expect(violation).toContain('no matching *.adapter.ts');
      expect(violation).toContain(PAIRING_STANDARD);
    });

    it('should fail an adapter with no port', () => {
      const [violation] = pairingViolations(
        [],
        ['infrastructure/adapter/capture.local.adapter.ts'],
      );

      expect(violation).toContain('no matching *.port.ts');
    });

    it('should pair a port with its technology-named adapter', () => {
      expect(
        pairingViolations(
          ['application/port/capture.port.ts'],
          ['infrastructure/adapter/capture.local.adapter.ts'],
        ),
      ).toEqual([]);
    });
  });

  describe('as the code stands', () => {
    it('should pair every port with an adapter and every adapter with a port', () => {
      expect(ports.length).toBeGreaterThan(0);
      expect(adapters.length).toBeGreaterThan(0);
      expect(pairingViolations(ports, adapters)).toEqual([]);
    });
  });
});
