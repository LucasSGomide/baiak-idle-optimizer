import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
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
 * Every input the tree is drawn from, in one card.
 *
 * These were two stacked cards — "Start from" and "What are you optimising for?" — which read as two
 * decisions when they are one: nothing on the screen means anything until all four are set, and
 * splitting them pushed the tree itself below the fold. One card, two rows, one divider.
 *
 * It composes rather than absorbs: the two halves stay separate components because they answer
 * genuinely different questions and are separately testable. Only the card is shared.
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
    <Card>
      <CardHeader>
        <CardTitle>Build</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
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

        <div className="border-border border-t pt-4">
          <ScoreControls
            filters={filters}
            targets={targets}
            filterKey={filterKey}
            target={target}
            onFilterChange={onFilterChange}
            onTargetChange={onTargetChange}
          />
        </div>
      </CardContent>
    </Card>
  );
}
