import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';
import type { FilterPreset, TargetOption } from '../types/talent-planner.type';
import { decodeScoreTarget, encodeScoreTarget, NO_TARGET } from '../utils/score-target.util';
import type { ScoreTarget } from '../utils/score-target.util';

interface ScoreControlsProps {
  /** Straight from the API — the picker never holds a filter list of its own. */
  filters: FilterPreset[];
  targets: TargetOption[];
  filterKey: string;
  target: ScoreTarget;
  onFilterChange: (filterKey: string) => void;
  onTargetChange: (target: ScoreTarget) => void;
}

/**
 * The two questions the gradient is computed from: *what do I care about* and *what am I fighting*.
 *
 * Both were previously invisible. The filter did not exist — every vocation ranked under the same
 * `dps` — and the target was `targets[0]`, a hunt nobody picked and nobody could see
 * (`talent-planner.page.tsx`). Making them explicit controls is most of the point of this screen.
 *
 * **Adding a filter never touches this file.** The options are whatever `GET /talents/filters/…`
 * returns, which is why the presets are seeded rows rather than a constant.
 */
export function ScoreControls({
  filters,
  targets,
  filterKey,
  target,
  onFilterChange,
  onTargetChange,
}: ScoreControlsProps) {
  const selected = filters.find((filter) => filter.key === filterKey);

  return (
    <>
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

      <div className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Target</span>
        <Select
          value={encodeScoreTarget(target)}
          onValueChange={(value) => onTargetChange(decodeScoreTarget(value))}
        >
          <SelectTrigger aria-label="Target">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {/* The default, and a real answer rather than a placeholder: with no target the
                  element weights go flat instead of favouring some hunt nobody chose. */}
            <SelectItem value={NO_TARGET}>No target</SelectItem>
            {targets.map((option) => (
              <SelectItem key={`hunt:${option.huntId}`} value={`hunt:${option.huntId}`}>
                {option.huntName}
              </SelectItem>
            ))}
            {targets
              .filter((option) => option.stageBossMonsterId !== null)
              .map((option) => (
                <SelectItem
                  key={`monster:${option.stageBossMonsterId}`}
                  value={`monster:${option.stageBossMonsterId}`}
                >
                  {option.stageBossName} (stage boss)
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
