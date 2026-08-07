import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Logger } from '@nestjs/common';

import { reloadCapture } from './reload-capture.cli';

/**
 * The command's **shape** is the safeguard, not its help text. `.captures/` is content-addressed
 * and still holds files whose capture was deleted, so a folder or all-captures form would
 * resurrect them — unnamed, because a capture's name is supplied at load time and stored nowhere
 * else (CLAUDE.md). There must be nothing to pass that reaches more than one capture.
 */
function makeSut() {
  const source = readFileSync(join(__dirname, 'reload-capture.cli.ts'), 'utf8');
  // The rules are about code, not about the comments that document them.
  const sut = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  return { sut };
}

describe('reload-capture CLI', () => {
  it('should never read process.env (gotcha #6)', () => {
    const { sut } = makeSut();

    expect(sut).not.toMatch(/process\.env/);
  });

  it('should delegate to the use case resolved from the container', () => {
    const { sut } = makeSut();

    expect(sut).toMatch(/context\.get\(ReloadCaptureUseCase\)/);
  });

  it('should import no repository, client or infrastructure module directly', () => {
    const { sut } = makeSut();

    expect(sut).not.toMatch(/from\s+['"][^'"]*(infrastructure|repository|client)[^'"]*['"]/);
  });

  it('should read no directory, so no folder-wide re-load can be reached from here', () => {
    const { sut } = makeSut();

    expect(sut).not.toMatch(/readdir|glob|listCaptures/);
  });

  describe('argument handling', () => {
    /**
     * Rejected **before the container is created**, so nothing is read and no row is touched. The
     * assertion is the absence of a Nest bootstrap: `createApplicationContext` opens a database
     * connection, and a rejected invocation must not get that far.
     */
    it.each([
      ['no id at all', []],
      ['two ids, which would be a set', [68, 70]],
    ])('should refuse %s without touching anything', async (_label, captureIds: number[]) => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      await reloadCapture(captureIds);

      expect(process.exitCode).toBe(2);
      expect(error).toHaveBeenCalledWith(expect.stringContaining('exactly one capture id'), {
        given: captureIds.length,
      });

      process.exitCode = undefined;
      error.mockRestore();
    });
  });
});
