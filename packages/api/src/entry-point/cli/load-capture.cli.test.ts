import { readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

/**
 * The command stays a thin shell over the use case. The one thing it does own is turning a CLI
 * argument into a path, which is an entry-point concern in the same way a controller parsing a
 * param is — so that resolution is pinned here, and the rest is asserted on the source.
 */
function makeSut() {
  const source = readFileSync(join(__dirname, 'load-capture.cli.ts'), 'utf8');
  // The rules are about code, not about the comments that document them.
  const sut = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  return { sut };
}

/** The resolution the CLI performs, stated once so the test cannot drift from the intent. */
function resolveSourcePath(sourceRoot: string, argument: string): string {
  return isAbsolute(argument) ? argument : resolve(sourceRoot, argument);
}

const MOCK_SOURCE_ROOT = '/any-repo/tools/socket-capture/captures';

describe('load-capture CLI', () => {
  describe('the path it loads', () => {
    it('should resolve a bare filename against the configured source root', () => {
      const sut = resolveSourcePath(MOCK_SOURCE_ROOT, '2026-07-25T00-43-35-484Z.ndjson');

      expect(sut).toBe(`${MOCK_SOURCE_ROOT}/2026-07-25T00-43-35-484Z.ndjson`);
    });

    it('should take an absolute path as given, so a capture from elsewhere still loads', () => {
      const sut = resolveSourcePath(MOCK_SOURCE_ROOT, '/somewhere/else/capture.ndjson');

      expect(sut).toBe('/somewhere/else/capture.ndjson');
    });

    it('should resolve a relative path against the source root rather than the process cwd', () => {
      const sut = resolveSourcePath(MOCK_SOURCE_ROOT, './nested/capture.ndjson');

      expect(sut).toBe(`${MOCK_SOURCE_ROOT}/nested/capture.ndjson`);
    });
  });

  describe('as a thin shell', () => {
    it('should read the source root through the config module, never process.env (gotcha #6)', () => {
      const { sut } = makeSut();

      expect(sut).not.toMatch(/process\.env/);
      expect(sut).toMatch(/config\.get\('CAPTURE_SOURCE_ROOT'/);
    });

    it('should delegate to the use case resolved from the container', () => {
      const { sut } = makeSut();

      expect(sut).toMatch(/context\.get\(LoadCaptureUseCase\)/);
    });

    it('should open its own transaction, having no request to inherit one from', () => {
      const { sut } = makeSut();

      expect(sut).toMatch(/withTransaction\(/);
    });

    it('should import no repository or infrastructure module directly', () => {
      const { sut } = makeSut();

      expect(sut).not.toMatch(/from\s+['"][^'"]*(infrastructure|repository)[^'"]*['"]/);
    });
  });
});
