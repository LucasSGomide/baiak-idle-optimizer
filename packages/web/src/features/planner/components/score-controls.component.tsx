import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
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
    <Card>
      <CardHeader>
        <CardTitle>What are you optimising for?</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Filter</span>
          <select
            className="bg-background rounded border px-2 py-1"
            aria-label="Filter"
            value={filterKey}
            onChange={(event) => onFilterChange(event.target.value)}
          >
            {filters.map((filter) => (
              <option key={filter.key} value={filter.key}>
                {filter.name}
              </option>
            ))}
          </select>
          {selected !== undefined && (
            <span className="text-muted-foreground text-xs">{selected.description}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Target</span>
          <select
            className="bg-background rounded border px-2 py-1"
            aria-label="Target"
            value={encodeScoreTarget(target)}
            onChange={(event) => onTargetChange(decodeScoreTarget(event.target.value))}
          >
            {/* The default, and a real answer rather than a placeholder: with no target the
                element weights go flat instead of favouring some hunt nobody chose. */}
            <option value={NO_TARGET}>No target</option>
            {targets.map((option) => (
              <option key={`hunt:${option.huntId}`} value={`hunt:${option.huntId}`}>
                {option.huntName}
              </option>
            ))}
            {targets
              .filter((option) => option.stageBossMonsterId !== null)
              .map((option) => (
                <option
                  key={`monster:${option.stageBossMonsterId}`}
                  value={`monster:${option.stageBossMonsterId}`}
                >
                  {option.stageBossName} (stage boss)
                </option>
              ))}
          </select>
        </label>
      </CardContent>
    </Card>
  );
}
