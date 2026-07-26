import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The CLI boots outside the HTTP entry-point, which is exactly where `process.env` creeps back in.
 * Oxlint bans it too (gotcha #6); this asserts the same rule survives a config change, and that the
 * command really does take its connection from the Nest container.
 */
function makeSut() {
  const source = readFileSync(join(__dirname, 'seed-reference.cli.ts'), 'utf8');
  // The rule is about code, not about the comment that documents it.
  const sut = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  return { sut };
}

describe('seed-reference CLI', () => {
  it('should never read process.env (gotcha #6)', () => {
    const { sut } = makeSut();

    expect(sut).not.toMatch(/process\.env/);
  });

  it('should take its database from the container, which reads the validated config', () => {
    const { sut } = makeSut();

    expect(sut).toMatch(/context\.get<AppDatabase>\(DATABASE\)/);
  });
});
