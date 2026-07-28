import { createRootRoute, createRoute } from '@tanstack/react-router';

import { CaptureDiffPage } from '../pages/capture-diff.page';
import { CaptureReportPage } from '../pages/capture-report.page';
import { CapturesPage } from '../pages/captures.page';

/**
 * The capture routes as the app declares them, for mounting in memory.
 *
 * Every page in this feature links to another one, so rendering any of them bare throws inside
 * `Link`. Mirroring the real tree here — same paths, same search validation — keeps the tests
 * honest about the navigation the screens actually declare. Rendering it is
 * `renderRouteTree`'s job, in `src/test/render.setup.tsx`.
 */
export function captureRouteTree() {
  const rootRoute = createRootRoute();

  const capturesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/captures',
    component: CapturesPage,
  });
  const compareRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/captures/compare',
    component: CaptureDiffPage,
    validateSearch: (search: Record<string, unknown>): { before?: number; after?: number } => ({
      ...(typeof search['before'] === 'undefined' ? {} : { before: Number(search['before']) }),
      ...(typeof search['after'] === 'undefined' ? {} : { after: Number(search['after']) }),
    }),
  });
  const reportRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/captures/$captureId',
    component: CaptureReportPage,
  });

  return rootRoute.addChildren([capturesRoute, compareRoute, reportRoute]);
}
