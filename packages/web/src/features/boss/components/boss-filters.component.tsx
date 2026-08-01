import { Button } from '@/shared/ui/button';
import type { BossElement } from '../types/boss.type';
import type { BossQuery } from '../utils/boss-filter.util';

/**
 * The seven elements, listed here rather than derived from the loaded bosses: the filter offers
 * every element the game has, and an element no boss on screen happens to deal is a legitimate
 * search that returns nothing.
 */
const ELEMENTS: BossElement[] = ['physical', 'energy', 'earth', 'fire', 'ice', 'holy', 'death'];

interface BossFiltersProps {
  query: BossQuery;
  onChange: (query: BossQuery) => void;
}

/**
 * Search, the `deals` filter, the resist sort and the level cap. Every control is instant — the 96
 * bosses are already in memory, so there is nothing to refetch and nothing to debounce.
 */
export function BossFilters({ query, onChange }: BossFiltersProps) {
  const toggleDeals = (element: BossElement) => {
    onChange({
      ...query,
      deals: query.deals.includes(element)
        ? query.deals.filter((entry) => entry !== element)
        : [...query.deals, element],
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Search</span>
          <input
            type="search"
            value={query.search}
            placeholder="Boss name or a drop"
            onChange={(event) => onChange({ ...query, search: event.target.value })}
            className="rounded border border-neutral-700 bg-transparent px-2 py-1"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Level at most</span>
          <input
            type="number"
            value={query.maxLevel ?? ''}
            placeholder="any"
            onChange={(event) =>
              onChange({
                ...query,
                maxLevel: event.target.value === '' ? undefined : Number(event.target.value),
              })
            }
            className="w-24 rounded border border-neutral-700 bg-transparent px-2 py-1"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Softest to</span>
          <select
            value={query.sortElement ?? ''}
            onChange={(event) =>
              onChange({
                ...query,
                sortElement:
                  event.target.value === '' ? undefined : (event.target.value as BossElement),
              })
            }
            className="rounded border border-neutral-700 bg-transparent px-2 py-1"
          >
            <option value="">Level order</option>
            {ELEMENTS.map((element) => (
              <option key={element} value={element}>
                {element}
              </option>
            ))}
          </select>
        </label>

        {query.sortElement !== undefined && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onChange({ ...query, isDescending: !query.isDescending })}
          >
            {query.isDescending ? 'Most resistant first' : 'Least resistant first'}
          </Button>
        )}
      </div>

      <fieldset className="flex flex-wrap items-center gap-3 text-sm">
        <legend className="text-muted-foreground">Deals</legend>
        {ELEMENTS.map((element) => (
          <label key={element} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={query.deals.includes(element)}
              onChange={() => toggleDeals(element)}
            />
            {element}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
