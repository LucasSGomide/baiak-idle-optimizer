import { Card, CardContent } from '@/shared/ui/card';
import type {
  FilterPreset,
  PlannerCharacter,
  PlannerVocation,
  TargetOption,
} from '../types/talent-planner.type';
import type { ScoreTarget } from '../utils/score-target.util';
import { BuildSource, type BuildSourceType } from './build-source.component';
import { ScoreControls } from './score-controls.component';

interface PlannerControlsProps {
  source: BuildSourceType;
  vocation: PlannerVocation;
  vocations: PlannerVocation[];
  characters: PlannerCharacter[];
  characterId: string | undefined;
  level: number;
  filters: FilterPreset[];
  targets: TargetOption[];
  filterKey: string;
  target: ScoreTarget;
  onSourceChange: (source: BuildSourceType) => void;
  onVocationChange: (vocation: PlannerVocation) => void;
  onCharacterChange: (character: PlannerCharacter) => void;
  onLevelChange: (level: number) => void;
  onFilterChange: (filterKey: string) => void;
  onTargetChange: (target: ScoreTarget) => void;
}

/**
 * Every input the tree is drawn from, in one card and one row.
 *
 * These were two stacked cards — "Start from" and "What are you optimising for?" — which read as two
 * decisions when they are one: nothing on the screen means anything until all of them are set, and
 * splitting them pushed the tree itself below the fold.
 *
 * The grid lives here rather than in either half, so the five controls share one set of column
 * widths. That is what stops the vocation picker sprawling: on its own it was the only flexible
 * column in a three-column row, so it took everything left over.
 *
 * It composes rather than absorbs — the two halves stay separate components because they answer
 * genuinely different questions and are separately testable. Each returns a fragment, so its fields
 * land as direct children of this grid.
 *
 * There is no card title. Five labelled controls already say what they are, and a heading above
 * them only pushed the tree further down.
 */
export function PlannerControls({
  source,
  vocation,
  vocations,
  characters,
  characterId,
  level,
  filters,
  targets,
  filterKey,
  target,
  onSourceChange,
  onVocationChange,
  onCharacterChange,
  onLevelChange,
  onFilterChange,
  onTargetChange,
}: PlannerControlsProps) {
  return (
    // `py-3` over the card's default `py-4`: this is a control strip, not a panel, and every row it
    // costs is a row the tree does not get.
    <Card className="py-3">
      <CardContent
        className={
          // Toggle and level size to their content; the three pickers share what is left evenly.
          'grid gap-4 md:grid-cols-[auto_minmax(7rem,1fr)_5.5rem_minmax(7rem,1fr)_minmax(7rem,1fr)] md:items-end'
        }
      >
        <BuildSource
          source={source}
          vocation={vocation}
          vocations={vocations}
          characters={characters}
          characterId={characterId}
          level={level}
          onSourceChange={onSourceChange}
          onVocationChange={onVocationChange}
          onCharacterChange={onCharacterChange}
          onLevelChange={onLevelChange}
        />

        <ScoreControls
          filters={filters}
          targets={targets}
          filterKey={filterKey}
          target={target}
          onFilterChange={onFilterChange}
          onTargetChange={onTargetChange}
        />
      </CardContent>
    </Card>
  );
}
