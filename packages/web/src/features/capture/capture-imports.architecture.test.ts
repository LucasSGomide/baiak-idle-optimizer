import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const FEATURE_ROOT = __dirname;

function featureFiles(): { name: string; source: string }[] {
  return readdirSync(FEATURE_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => ({
      name: entry.name,
      source: readFileSync(join(FEATURE_ROOT, entry.name), 'utf8'),
    }));
}

const GENERATED_CLIENT = /from\s+['"][^'"]*api\/generated[^'"]*['"]/;
const OTHER_FEATURE = /from\s+['"](?:@\/features\/(?!capture\/)|\.\.\/(?!capture\/)[a-z-]+\/)/;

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
