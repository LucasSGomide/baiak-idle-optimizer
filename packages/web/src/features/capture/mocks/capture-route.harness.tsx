import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { render } from '@testing-library/react';

import { CaptureDiffPage } from '../pages/capture-diff.page';
import { CaptureReportPage } from '../pages/capture-report.page';
import { CapturesPage } from '../pages/captures.page';

/**
 * The capture routes, mounted in memory for the integration tier.
 *
 * Every page in this feature links to another one, so rendering any of them bare throws inside
 * `Link`. Mirroring the real route tree here — same paths, same search validation — keeps the tests
 * honest about the navigation the screens actually declare.
 */
export function renderCaptureRoute(initialEntry: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

  const router = createRouter({
    routeTree: rootRoute.addChildren([capturesRoute, compareRoute, reportRoute]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}
