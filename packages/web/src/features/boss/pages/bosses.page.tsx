import { useNavigate, useSearch } from '@tanstack/react-router';
import { useMemo } from 'react';

import { useBossCatalogControllerBosses } from '@/api/generated/bosses/bosses';
import { Pager } from '@/shared/ui/pager.component';
import { BossCard } from '../components/boss-card.component';
import { BossFilterDrawer } from '../components/boss-filter-drawer.component';
import { BossFilters } from '../components/boss-filters.component';
import type { BossCatalog } from '../types/boss.type';
import { bossLevelBounds, selectBosses, type BossQuery } from '../utils/boss-filter.util';
import {
  BOSS_PAGE_SIZES,
  bossesSearchQuery,
  bossesSearchState,
  pageOfBosses,
  withBossPage,
  withBossPageSize,
  withBossQuery,
} from '../utils/bosses-search.util';

/**
 * Every standalone boss the game ships, in the level order the API returned them in.
 *
 * The page owns the query; the card renders from props (architecture-web.md, Data access), which is
 * what keeps the generated client out of a `*.component.tsx` without an oxlint override.
 */
export function BossesPage() {
  const { data: catalog, isPending, isError, error } = useBossCatalogControllerBosses();

  return (
    <section>
      <h1 className="text-xl font-semibold">Bosses</h1>
      <p className="text-muted-foreground mt-1">
        The standalone bosses — the ones you travel to, not the stage boss at the end of a hunt.
        Ordered by the level they unlock at.
      </p>

      <div className="mt-6">
        {isPending && <p className="text-muted-foreground">Loading bosses…</p>}

        {isError && (
          <p role="alert" className="text-destructive">
            Could not load bosses: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {catalog !== undefined && <BossGrid catalog={catalog} />}
      </div>
    </section>
  );
}

/**
 * Filtering and ordering run in memory over the 96 already loaded — no refetch, no debounce. The
 * query lives in the URL, so a refresh keeps it and "the rods a druid can use" is a link.
 */
function BossGrid({ catalog }: { catalog: BossCatalog }) {
  const search = useSearch({ from: '/bosses' });
  const navigate = useNavigate();
  // Memoised on the URL's own values rather than on `query`, which is a fresh object every render.
  const query = useMemo(() => bossesSearchQuery(search), [search]);
  // The items ship deduped and a loot row names only its key, so the grid indexes them once for the
  // 96 cards rather than each card scanning 754 rows.
  const itemsByKey = useMemo(
    () => new Map(catalog.items.map((item) => [item.gameKey, item])),
    [catalog.items],
  );

  if (catalog.bosses.length === 0) {
    return <p className="text-muted-foreground">No bosses have been seeded yet.</p>;
  }

  // Filter and order first, then cut the page out of the result — see `pageOfBosses`.
  const shown = selectBosses(catalog.bosses, query, itemsByKey);
  const state = bossesSearchState(search);
  const { items: paged, pageIndex, pageCount } = pageOfBosses(shown, state);
  const bounds = bossLevelBounds(catalog.bosses);
  const applyQuery = (next: BossQuery) => {
    void navigate({ to: '/bosses', search: withBossQuery(search, next) });
  };

  // The card carries its own fixed height, so the grid needs no `items-start` and no row sizing —
  // there is no expanded sibling left to stretch a row to.
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <BossFilters query={query} onChange={applyQuery} />
        <BossFilterDrawer query={query} bounds={bounds} onApply={applyQuery} />
      </div>

      {shown.length === 0 ? (
        <p className="text-muted-foreground">No boss matches that search.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {paged.map((entry) => (
            <li key={entry.boss.bossId}>
              <BossCard
                boss={entry.boss}
                drops={entry.drops}
                highlightedElements={query.sortElements}
                itemsByKey={itemsByKey}
              />
            </li>
          ))}
        </ul>
      )}

      {shown.length > 0 && (
        <Pager
          pageIndex={pageIndex}
          pageCount={pageCount}
          pageSize={state.pageSize}
          pageSizeOptions={[...BOSS_PAGE_SIZES]}
          total={shown.length}
          itemLabel="Cards"
          onPageIndexChange={(nextIndex) => {
            void navigate({ to: '/bosses', search: withBossPage(search, nextIndex + 1) });
          }}
          onPageSizeChange={(nextSize) => {
            void navigate({ to: '/bosses', search: withBossPageSize(search, nextSize) });
          }}
        />
      )}
    </div>
  );
}
