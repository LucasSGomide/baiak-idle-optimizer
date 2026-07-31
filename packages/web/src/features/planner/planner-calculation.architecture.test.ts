import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const FEATURE_ROOT = __dirname;

function sourceFiles(directory = FEATURE_ROOT, prefix = ''): { name: string; source: string }[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    const name = prefix === '' ? entry.name : `${prefix}/${entry.name}`;

    if (entry.isDirectory()) return sourceFiles(path, name);
    if (!/\.tsx?$/.test(entry.name)) return [];
    if (entry.name.includes('.test.') || entry.name.includes('.mock.')) return [];

    return [{ name, source: readFileSync(path, 'utf8') }];
  });
}

/** Strips comments, so prose about the cost model is not mistaken for the cost model. */
function code(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^\s*\*.*$/gm, '');
}

/**
 * Non-negotiable 9, made mechanical for the planner.
 *
 * The talent cost model — smalls at `cost × r(r+1)/2`, notables flat — is the single most tempting
 * thing to reimplement here, because a live point counter *feels* like it needs one. It does not:
 * every total on this screen comes back from the evaluation endpoint. A second copy of the formula
 * on the client is how a planner starts quietly disagreeing with the game.
 *
 * These are deliberately crude greps. A cleverer check would be easier to slip past, and the rule
 * is absolute rather than nuanced: no arithmetic over cost or rank lives in this folder.
 */
describe('planner feature calculation', () => {
  it('never does arithmetic over a node cost', () => {
    const offenders = sourceFiles()
      .filter((file) => /\bcost\b\s*[*+/-]|[*+/-]\s*\w*[Cc]ost\b/.test(code(file.source)))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });

  it('never sums or reduces over an allocation', () => {
    const offenders = sourceFiles()
      .filter((file) => /\.reduce\(/.test(code(file.source)))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });

  it('reads the point totals straight off the API response', () => {
    const summary = sourceFiles().find((file) =>
      file.name.endsWith('allocation-summary.component.tsx'),
    );

    expect(summary).toBeDefined();
    for (const field of ['evaluation.spent', 'evaluation.unspent', 'evaluation.budget']) {
      expect(summary?.source).toContain(field);
    }
  });

  it('never builds an import code of its own', () => {
    const offenders = sourceFiles()
      .filter((file) => /['"`]BT1-/.test(code(file.source)))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });
});
