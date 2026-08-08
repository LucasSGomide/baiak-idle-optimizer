import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SOURCE_ROOT = join(__dirname, '..', '..');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) return sourceFiles(path);

    // This file names the package to look for it, so the scan skips specs rather than find itself.
    return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
  });
}

describe('the hover card primitive', () => {
  it('is wrapped exactly once, so no feature reaches for Radix directly', () => {
    const importers = sourceFiles(SOURCE_ROOT).filter((path) =>
      readFileSync(path, 'utf8').includes('@radix-ui/react-hover-card'),
    );

    expect(importers.map((path) => path.replace(`${SOURCE_ROOT}/`, ''))).toEqual([
      'shared/ui/hover-card.tsx',
    ]);
  });
});
