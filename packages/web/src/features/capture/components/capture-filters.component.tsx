import { MultiSelect } from '@/shared/ui/multi-select';
import type { CaptureKind } from '../types/capture.type';
import type { CaptureQuery } from '../utils/capture-filter.util';

/**
 * Both kinds, listed here rather than derived from the loaded captures: the filter offers every
 * kind the recorder produces, and a kind nothing on screen happens to be is a legitimate filter
 * that returns nothing.
 */
const KIND_OPTIONS: { value: CaptureKind; label: string }[] = [
  { value: 'hunt', label: 'hunt' },
  { value: 'boss_run', label: 'boss run' },
];

interface CaptureFiltersProps {
  query: CaptureQuery;
  onChange: (query: CaptureQuery) => void;
}

/**
 * Search and the kind filter. Both are instant — the captures are already in memory, so there is
 * nothing to refetch and nothing to debounce.
 */
export function CaptureFilters({ query, onChange }: CaptureFiltersProps) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Search</span>
        <input
          type="search"
          value={query.search}
          placeholder="Capture or hunt name"
          onChange={(event) => onChange({ ...query, search: event.target.value })}
          className="border-input rounded border bg-transparent px-2 py-1"
        />
      </label>

      <div className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Kind</span>
        <MultiSelect
          options={KIND_OPTIONS}
          value={query.kinds}
          onChange={(kinds) => onChange({ ...query, kinds })}
          placeholder="Any kind"
          label="Kind"
          className="w-44"
        />
      </div>
    </div>
  );
}
