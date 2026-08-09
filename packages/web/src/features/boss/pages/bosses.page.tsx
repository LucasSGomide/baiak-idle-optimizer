import { useNavigate, useSearch } from '@tanstack/react-router';
import { useMemo } from 'react';

import { useBossCatalogControllerBosses } from '@/api/generated/bosses/bosses';
import { BossCard } from '../components/boss-card.component';
import { BossFilters } from '../components/boss-filters.component';
import type { BossCatalog } from '../types/boss.type';
import { selectBosses } from '../utils/boss-filter.util';
import { bossesSearchQuery, withBossQuery } from '../utils/bosses-search.util';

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

  const shown = selectBosses(catalog.bosses, query);

  // The card carries its own fixed height, so the grid needs no `items-start` and no row sizing —
  // there is no expanded sibling left to stretch a row to.
  return (
    <div className="space-y-6">
      <BossFilters
        query={query}
        onChange={(next) => {
          void navigate({ to: '/bosses', search: withBossQuery(search, next) });
        }}
      />

      {shown.length === 0 ? (
        <p className="text-muted-foreground">No boss matches that search.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((boss) => (
            <li key={boss.bossId}>
              <BossCard
                boss={boss}
                highlightedElements={query.sortElements}
                itemsByKey={itemsByKey}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
