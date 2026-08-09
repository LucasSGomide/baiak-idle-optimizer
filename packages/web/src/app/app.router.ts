import { createRootRoute, createRoute, createRouter } from '@tanstack/react-router';

import { BossesPage } from '@/features/boss/pages/bosses.page';
import { parseBossesSearch, type BossesSearch } from '@/features/boss/utils/bosses-search.util';
import { CaptureDiffPage } from '@/features/capture/pages/capture-diff.page';
import { CaptureReportPage } from '@/features/capture/pages/capture-report.page';
import { CapturesPage } from '@/features/capture/pages/captures.page';
import {
  parseCapturesSearch,
  type CapturesSearch,
} from '@/features/capture/utils/captures-search.util';
import { CharactersPage } from '@/features/character/pages/characters.page';
import { HomePage } from '@/features/home/pages/home.page';
import { TalentPlannerPage } from '@/features/planner/pages/talent-planner.page';
import { TargetContextPage } from '@/features/planner/pages/target-context.page';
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

/**
 * Paging lives in the URL rather than in page state, so returning from a capture's report lands on
 * the page the user left rather than back at the top of a growing table.
 */
const capturesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/captures',
  component: CapturesPage,
  validateSearch: (search: Record<string, unknown>): CapturesSearch => parseCapturesSearch(search),
});

/**
 * `/captures/compare` is declared before `/captures/$captureId` for readability only — Tanstack
 * Router already ranks a static segment above a dynamic one, so `compare` is never swallowed by the
 * id route.
 */
const captureCompareRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/captures/compare',
  component: CaptureDiffPage,
  validateSearch: (search: Record<string, unknown>): { before?: number; after?: number } => ({
    ...(typeof search['before'] === 'undefined' ? {} : { before: Number(search['before']) }),
    ...(typeof search['after'] === 'undefined' ? {} : { after: Number(search['after']) }),
  }),
});

const captureReportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/captures/$captureId',
  component: CaptureReportPage,
});

/** The picker every planner screen will reuse; it ships with the contract, not with a planner. */
const targetContextRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planner/target',
  component: TargetContextPage,
});

/** The tree planner itself, on the picker's feature folder rather than a sibling of it. */
const talentPlannerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planner/talents',
  component: TalentPlannerPage,
});

/**
 * Reference browsing — the standalone bosses, not the stage boss of a hunt. The filters live in the
 * URL for the same reason the captures table's paging does: so the screen survives a refresh and
 * can be linked to.
 */
const bossesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/bosses',
  component: BossesPage,
  validateSearch: (search: Record<string, unknown>): BossesSearch => parseBossesSearch(search),
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  charactersRoute,
  capturesRoute,
  captureCompareRoute,
  captureReportRoute,
  targetContextRoute,
  talentPlannerRoute,
  bossesRoute,
]);

export function createAppRouter() {
  return createRouter({ routeTree });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
