import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const FEATURES_ROOT = __dirname;

/** The only subfolders a feature may have (architecture-web.md, Layout). */
const ALLOWED_SUBFOLDERS = ['pages', 'components', 'utils', 'types', 'mocks', 'hooks'];

const MOCK_FILE = /\.(mock\.ts|msw\.mock\.ts|harness\.tsx)$/;

function featureNames(): string[] {
  return readdirSync(FEATURES_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

function subfolderNames(feature: string): string[] {
  return readdirSync(join(FEATURES_ROOT, feature), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

/** Every file under a feature, named `<subfolder>/<file>` or `<file>` at the feature root. */
function featureFiles(feature: string): string[] {
  function walk(directory: string, prefix: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const name = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      return entry.isDirectory() ? walk(join(directory, entry.name), name) : [name];
    });
  }

  return walk(join(FEATURES_ROOT, feature), '');
}

/**
 * Feature folders are grouped by type, and a folder is created only once it has a file to hold —
 * `home/` does not get five empty directories to look symmetrical.
 */
describe('feature folder structure', () => {
  it('groups every feature into the allowed type subfolders', () => {
    const offenders = featureNames().flatMap((feature) =>
      subfolderNames(feature)
        .filter((subfolder) => !ALLOWED_SUBFOLDERS.includes(subfolder))
        .map((subfolder) => `${feature}/${subfolder}`),
    );

    expect(offenders).toEqual([]);
  });

  it('creates a subfolder only when it holds at least one file', () => {
    const empty = featureNames().flatMap((feature) =>
      subfolderNames(feature)
        .filter((subfolder) => readdirSync(join(FEATURES_ROOT, feature, subfolder)).length === 0)
        .map((subfolder) => `${feature}/${subfolder}`),
    );

    expect(empty).toEqual([]);
  });

  it('builds every table out of shared/ui rather than out of raw elements', () => {
    const offenders = featureNames().flatMap((feature) =>
      featureFiles(feature)
        .filter((file) => file.endsWith('.tsx'))
        .filter((file) =>
          /<(table|thead|tbody)[\s>]/.test(
            readFileSync(join(FEATURES_ROOT, feature, file), 'utf8'),
          ),
        )
        .map((file) => `${feature}/${file}`),
    );

    expect(offenders).toEqual([]);
  });

  it('keeps every mock, MSW handler and harness in its feature mocks/', () => {
    const misplaced = featureNames().flatMap((feature) =>
      featureFiles(feature)
        .filter((file) => MOCK_FILE.test(file))
        .filter((file) => !file.startsWith('mocks/'))
        .map((file) => `${feature}/${file}`),
    );

    expect(misplaced).toEqual([]);
  });
});
