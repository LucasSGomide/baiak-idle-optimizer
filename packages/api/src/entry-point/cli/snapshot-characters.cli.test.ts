import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The command must stay a thin shell over the use case — roadmap 04's capture hooks invoke the use
 * case directly, so any logic living here would be invisible to them. Same source-level assertions
 * as the seed-reference CLI: no `process.env` (gotcha #6), and no reaching past the container.
 */
function makeSut() {
  const source = readFileSync(join(__dirname, 'snapshot-characters.cli.ts'), 'utf8');
  // The rules are about code, not about the comments that document them.
  const sut = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  return { sut };
}

describe('snapshot-characters CLI', () => {
  it('should never read process.env (gotcha #6)', () => {
    const { sut } = makeSut();

    expect(sut).not.toMatch(/process\.env/);
  });

  it('should delegate to the use case resolved from the container', () => {
    const { sut } = makeSut();

    expect(sut).toMatch(/context\.get\(SnapshotCharactersUseCase\)/);
  });

  it('should import no repository, client or infrastructure module directly', () => {
    const { sut } = makeSut();

    expect(sut).not.toMatch(/from\s+['"][^'"]*(infrastructure|repository|client)[^'"]*['"]/);
  });
});
