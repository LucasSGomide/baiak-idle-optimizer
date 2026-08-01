import { useBossCatalogControllerBosses } from '@/api/generated/bosses/bosses';
import { BossCard } from '../components/boss-card.component';
import type { BossCatalog } from '../types/boss.type';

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

function BossGrid({ catalog }: { catalog: BossCatalog }) {
  if (catalog.bosses.length === 0) {
    return <p className="text-muted-foreground">No bosses have been seeded yet.</p>;
  }

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {catalog.bosses.map((boss) => (
        <li key={boss.bossId}>
          <BossCard boss={boss} />
        </li>
      ))}
    </ul>
  );
}
