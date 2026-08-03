import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import type { FilterPreset } from '../types/talent-planner.type';

interface ScoreControlsProps {
  /** Straight from the API — the picker never holds a filter list of its own. */
  filters: FilterPreset[];
  filterKey: string;
  onFilterChange: (filterKey: string) => void;
}

/**
 * The one question the gradient is computed from: *what do I care about*.
 *
 * It was previously invisible — every vocation ranked under the same `dps` — and making it an
 * explicit control is most of the point of this screen.
 *
 * **There is deliberately no target picker.** The scoring endpoint still takes one, but this screen
 * never sets it, so element weights stay flat. `explorations/07` measured a 90%-resist monster
 * taking a tenth of the damage a 0%-resist one does; a swing that large drives the ranking while
 * nothing here can show what it bought. Doc 44 reinstates a picker beside a damage prediction that
 * makes the number readable. `/planner/target` is a different screen and keeps its own.
 *
 * **Adding a filter never touches this file.** The options are whatever `GET /talents/filters/…`
 * returns, which is why the presets are seeded rows rather than a constant.
 */
export function ScoreControls({ filters, filterKey, onFilterChange }: ScoreControlsProps) {
  const selected = filters.find((filter) => filter.key === filterKey);

  return (
    // No wrapper: the field lands as a direct child of the control grid in
    // `planner-controls.component.tsx`, so it shares that row's column widths.
    <div className="flex flex-col gap-1 text-sm">
      {/*
          Inline and parenthesised: as a line under the select the description made this column
          taller than the four beside it, which knocked the whole control row out of alignment.

          It truncates rather than wrapping, for the same reason — and a truncated sentence you
          cannot finish reading is worse than no sentence, so the whole label is also its own
          tooltip. Radix opens on focus as well as hover, so it stays reachable by keyboard.
        */}
      <Tooltip>
        {/*
            `TooltipTrigger` renders a real button, which is the point: a clipped sentence that only
            opens on hover cannot be read without a mouse. Styled as text because it is a label —
            it just happens to be one that reveals the rest of itself.
          */}
        <TooltipTrigger className="text-muted-foreground w-fit max-w-full cursor-help truncate text-left">
          Filter
          {selected !== undefined && <> ({selected.description})</>}
        </TooltipTrigger>
        <TooltipContent>
          {selected === undefined ? 'Filter' : `Filter — ${selected.description}`}
        </TooltipContent>
      </Tooltip>
      <Select value={filterKey} onValueChange={onFilterChange}>
        <SelectTrigger aria-label="Filter">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {filters.map((filter) => (
            <SelectItem key={filter.key} value={filter.key}>
              {filter.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
