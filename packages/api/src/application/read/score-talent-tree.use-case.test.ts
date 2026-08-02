import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('ScoreTalentTreeUseCase imports', () => {
  const source = readFileSync(join(__dirname, 'score-talent-tree.use-case.ts'), 'utf8');

  /**
   * Non-negotiable 2 / gotcha #4, asserted rather than assumed.
   *
   * This use case is the one most likely to break it: `BuildHuntContextUseCase` and
   * `BuildMonsterContextUseCase` already answer "what am I fighting", and calling one would be the
   * obvious shortcut. The derivation is shared through `target-context.util.ts` instead — a module,
   * not a use case — which is the same call `BuildMarginalLadderUseCase` made.
   *
   * `packages/api/.oxlintrc.json` also fails the build for this. The test exists because the lint
   * rule is a path pattern and this file is the one where a future refactor would most want an
   * exemption.
   */
  it('should not import another use case', () => {
    const useCaseImports = source
      .split('\n')
      .filter((line) => line.startsWith('import'))
      .filter((line) => /use-case'/.test(line))
      // Its own types are declared in this file; nothing else may come from a `.use-case`.
      .filter((line) => !line.includes('./score-talent-tree.use-case'));

    expect(useCaseImports).toEqual([]);
  });

  it('should derive the target context through the shared util rather than a use case', () => {
    // Import lines only — the class names are named in this file's doc comment on purpose, saying
    // why they are *not* called.
    const imports = source.split('\n').filter((line) => line.startsWith('import'));

    expect(source).toContain("from './target-context.util'");
    expect(imports.filter((line) => line.includes('BuildHuntContextUseCase'))).toEqual([]);
    expect(imports.filter((line) => line.includes('BuildMonsterContextUseCase'))).toEqual([]);
  });

  it('should not import a Drizzle schema or the database config', () => {
    // Non-negotiable 1: the application layer speaks to DAO interfaces only.
    expect(source).not.toMatch(/config\/database/);
    expect(source).not.toMatch(/drizzle/);
  });
});
