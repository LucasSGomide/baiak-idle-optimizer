import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const routerSource = readFileSync(join(__dirname, 'app.router.ts'), 'utf8');
const layoutSource = readFileSync(join(__dirname, 'root-layout.component.tsx'), 'utf8');

/** Every `path: '…'` the route tree declares. */
function routePaths(): string[] {
  return [...routerSource.matchAll(/\bpath:\s*'([^']+)'/g)].map(([, path = '']) => path);
}

/** Every `to="…"` the shell's nav links to. */
function navPaths(): string[] {
  return [...layoutSource.matchAll(/<Link\s+to="([^"]+)"/g)].map(([, path = '']) => path);
}

/**
 * A route nothing links to is a screen that does not exist as far as anyone using the app is
 * concerned — it can only be reached by typing the URL. That is exactly how the talent planner
 * shipped: the route was registered and the nav was not touched, so the page was invisible.
 *
 * Two kinds of route are legitimately absent from the nav and are excluded rather than flagged:
 *
 * - a **detail** route, which carries a `$param` and is reached by clicking a row in a list;
 * - a **sub-route** whose parent segment is already linked, like `/captures/compare` under
 *   `/captures`.
 *
 * Anything else has to be in the shell's nav.
 */
describe('app navigation', () => {
  it('finds the routes and the nav links it is checking, rather than passing vacuously', () => {
    expect(routePaths()).toEqual(expect.arrayContaining(['/', '/characters', '/captures']));
    expect(navPaths().length).toBeGreaterThan(2);
  });

  it('links every top-level screen from the shell', () => {
    const nav = navPaths();

    const unreachable = routePaths().filter((path) => {
      if (path.includes('$')) return false;
      if (nav.includes(path)) return false;

      // `/captures/compare` is reachable if `/captures` is linked.
      const parent = path.slice(0, path.lastIndexOf('/'));

      return parent === '' ? false : !nav.includes(parent);
    });

    expect(unreachable).toEqual([]);
  });

  it('links nothing that is not a declared route', () => {
    const routes = routePaths();

    expect(navPaths().filter((path) => !routes.includes(path))).toEqual([]);
  });
});
