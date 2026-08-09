import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { MultiSelect } from '@/shared/ui/multi-select';
import { BOSS_ELEMENTS, type BossQuery } from '../utils/boss-filter.util';
import { filterOptionLabel } from '../utils/boss-format.util';

/** The element is its own label, sentence-cased for the screen — `fire` reads `Fire`. */
const ELEMENT_OPTIONS = BOSS_ELEMENTS.map((element) => ({
  value: element,
  label: filterOptionLabel(element),
}));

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
      {/* Explicit `htmlFor`: the lint rule cannot see a control through a component boundary. */}
      <label htmlFor="boss-search" className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Search</span>
        <Input
          id="boss-search"
          type="search"
          value={query.search}
          placeholder="Boss name or a drop"
          onChange={(event) => onChange({ ...query, search: event.target.value })}
          className="w-56"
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
          onClick={() => onChange({ ...query, isDescending: !query.isDescending })}
        >
          {query.isDescending ? 'Most resistant first' : 'Least resistant first'}
        </Button>
      )}
    </div>
  );
}
