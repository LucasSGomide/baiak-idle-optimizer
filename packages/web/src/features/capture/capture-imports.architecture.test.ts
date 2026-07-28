import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const FEATURE_ROOT = __dirname;

/**
 * The feature is nested by type (`pages/`, `components/`, `utils/`, …), so discovery walks the
 * tree instead of listing one directory. Names are reported relative to the feature root so a
 * failure says which file broke the rule and where it sits.
 */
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
/**
 * Absolute reaches at any feature, and relative reaches that climb out of `capture/` — from a
 * type subfolder that is `../../<feature>/`. A sibling subfolder (`../components/x`) is legal.
 */
const OTHER_FEATURE = /from\s+['"](?:@\/features\/(?!capture\/)|\.\.\/\.\.\/(?!\.)[a-z-]+\/)/;

/**
 * `packages/web/.oxlintrc.json` already fails the build on both of these. This asserts the same two
 * rules from inside the feature, so the reason survives even if someone reaches for an override.
 */
describe('capture feature imports', () => {
  it('reaches the generated client only from pages and hooks, never from a component', () => {
    const offenders = featureFiles()
      .filter((file) => file.name.includes('.component.'))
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
