import { createRootRoute, createRoute } from '@tanstack/react-router';

import { BossesPage } from '../pages/bosses.page';
import { parseBossesSearch, type BossesSearch } from '../utils/bosses-search.util';

/**
 * The boss route as the app declares it, for mounting in memory.
 *
 * The page reads its filters from the search params, so rendering it bare throws — and the point of
 * the tests is what the URL says, which only the real `validateSearch` can prove. Rendering it is
 * `renderRouteTree`'s job, in `src/test/render.setup.tsx`.
 */
export function bossRouteTree() {
  const rootRoute = createRootRoute();

  const bossesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/bosses',
    component: BossesPage,
    validateSearch: (search: Record<string, unknown>): BossesSearch => parseBossesSearch(search),
  });

  return rootRoute.addChildren([bossesRoute]);
}
