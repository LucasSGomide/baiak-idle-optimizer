import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AnyRoute } from '@tanstack/react-router';
import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';

/**
 * The one render helper. `.harness.tsx` is retired and there is no per-feature equivalent
 * (architecture-web.md) — a feature contributes its route tree, never its own way of rendering.
 *
 * Retries are off: a test asserting an error state should not wait through three attempts.
 */
function makeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** For a page that renders standalone — no router, just server state. */
export function renderWithQuery(ui: ReactElement) {
  return render(<QueryClientProvider client={makeQueryClient()}>{ui}</QueryClientProvider>);
}

/**
 * For a page that links to another one: rendering it bare throws inside `Link`, so the feature's
 * real route tree is mounted in memory — same paths, same search validation.
 */
export function renderRouteTree(rootRoute: AnyRoute, initialEntry: string) {
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });

  return render(
    <QueryClientProvider client={makeQueryClient()}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}
