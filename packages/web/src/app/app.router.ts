import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';

import { CaptureReportPage } from '@/features/capture/capture-report.page';
import { CapturesPage } from '@/features/capture/captures.page';
import { CharactersPage } from '@/features/character/characters.page';
import { HomePage } from '@/features/home/home.page';
import { RootLayout } from './root-layout.component';

/**
 * Code-based route tree (architecture-web.md, Routing). Every route points at a
 * `features/**\/*.page.tsx`; nothing here holds view logic of its own.
 */
const rootRoute = createRootRoute({ component: RootLayout });

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
});

const charactersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/characters',
  component: CharactersPage,
});

const capturesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/captures',
  component: CapturesPage,
});

const captureReportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/captures/$captureId',
  component: CaptureReportPage,
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  charactersRoute,
  capturesRoute,
  captureReportRoute,
]);

export function createAppRouter() {
  return createRouter({ routeTree });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
