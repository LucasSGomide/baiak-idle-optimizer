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

/**
 * For a page that renders standalone — no router, just server state.
 *
 * `seed` pre-populates the cache so a component reading a query can be unit-tested with data handed
 * to it, no MSW and no network — the same contract as passing a prop, for the case where the data
 * arrives through Tanstack Query instead. A test that wants the fetch itself uses MSW and belongs
 * in the integration tier.
 */
export function renderWithQuery(ui: ReactElement, seed?: (client: QueryClient) => void) {
  const client = makeQueryClient();
  seed?.(client);

  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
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

  // The router comes back so a test can assert on the URL a screen navigated to — state a screen
  // keeps in the search params is only observable there.
  return {
    ...render(
      <QueryClientProvider client={makeQueryClient()}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    ),
    router,
  };
}
