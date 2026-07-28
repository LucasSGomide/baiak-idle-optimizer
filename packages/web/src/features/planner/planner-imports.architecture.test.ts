import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const FEATURE_ROOT = __dirname;

function featureFiles(directory = FEATURE_ROOT, prefix = ''): { name: string; source: string }[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    const name = prefix === '' ? entry.name : `${prefix}/${entry.name}`;

    if (entry.isDirectory()) {
      return featureFiles(path, name);
    }

    return /\.tsx?$/.test(entry.name) ? [{ name, source: readFileSync(path, 'utf8') }] : [];
  });
}

const GENERATED_CLIENT = /from\s+['"][^'"]*api\/generated[^'"]*['"]/;
const OTHER_FEATURE = /from\s+['"](?:@\/features\/(?!planner\/)|\.\.\/\.\.\/(?!\.)[a-z-]+\/)/;

/**
 * `packages/web/.oxlintrc.json` already fails the build on these. Asserting them from inside the
 * feature keeps the reason with the code, so the picker every planner reuses cannot quietly grow a
 * client call or a reach into another feature.
 */
describe('planner feature imports', () => {
  it('reaches the generated client only from pages, never from a component', () => {
    const offenders = featureFiles()
      .filter((file) => file.name.includes('.component.') && !file.name.includes('.test.'))
      .filter((file) => GENERATED_CLIENT.test(file.source))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });

  it('is typed by the generated contract rather than by hand-written shapes', () => {
    const types = featureFiles().filter((file) => file.name.endsWith('.type.ts'));

    expect(types.length).toBeGreaterThan(0);
    expect(types.every((file) => GENERATED_CLIENT.test(file.source))).toBe(true);
  });

  it('never imports another feature folder', () => {
    const offenders = featureFiles()
      .filter((file) => OTHER_FEATURE.test(file.source))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });
});
