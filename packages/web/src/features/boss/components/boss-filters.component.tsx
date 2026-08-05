import { Button } from '@/shared/ui/button';
import { MultiSelect } from '@/shared/ui/multi-select';
import type { BossElement } from '../types/boss.type';
import type { BossQuery } from '../utils/boss-filter.util';

/**
 * The seven elements, listed here rather than derived from the loaded bosses: the filter offers
 * every element the game has, and an element no boss on screen happens to deal is a legitimate
 * search that returns nothing.
 */
const ELEMENTS: BossElement[] = ['physical', 'energy', 'earth', 'fire', 'ice', 'holy', 'death'];

/** The element *is* its own label — there is nothing to prettify, so the map is mechanical. */
const ELEMENT_OPTIONS = ELEMENTS.map((element) => ({ value: element, label: element }));

interface BossFiltersProps {
  query: BossQuery;
  onChange: (query: BossQuery) => void;
}

/**
 * Search, the `deals` filter and the resist sort. Every control is instant — the 96 bosses are
 * already in memory, so there is nothing to refetch and nothing to debounce.
 */
export function BossFilters({ query, onChange }: BossFiltersProps) {
  return (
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

      <div className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Deals</span>
        <MultiSelect
          options={ELEMENT_OPTIONS}
          value={query.deals}
          onChange={(deals) => onChange({ ...query, deals })}
          placeholder="Any element"
          label="Deals"
          className="w-44"
        />
      </div>

      <div className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Softest to</span>
        {/*
            No "Level order" option any more — an empty selection is what clears the sort, and the
            clear action inside the list is how you get back to it.
          */}
        <MultiSelect
          options={ELEMENT_OPTIONS}
          value={query.sortElements}
          onChange={(sortElements) => onChange({ ...query, sortElements })}
          placeholder="Level order"
          label="Softest to"
          className="w-44"
        />
      </div>

      {query.sortElements.length > 0 && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange({ ...query, isDescending: !query.isDescending })}
        >
          {query.isDescending ? 'Most resistant first' : 'Least resistant first'}
        </Button>
      )}
    </div>
  );
}
