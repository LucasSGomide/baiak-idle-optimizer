import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import type { PlannerCharacter, PlannerVocation } from '../types/talent-planner.type';

export type BuildSourceType = 'new' | 'snapshot';

interface BuildSourceProps {
  source: BuildSourceType;
  vocation: PlannerVocation;
  vocations: PlannerVocation[];
  characters: PlannerCharacter[];
  /** The character currently loaded from, so the picker keeps its selection. */
  characterId: string | undefined;
  level: number;
  onSourceChange: (source: BuildSourceType) => void;
  onVocationChange: (vocation: PlannerVocation) => void;
  onCharacterChange: (character: PlannerCharacter) => void;
  onLevelChange: (level: number) => void;
}

/**
 * Where the build starts: from nothing, or from a character you actually play.
 *
 * These were one control before — a bare vocation dropdown — which quietly assumed every session
 * begins from an empty tree. Most do not: the common case is "what should I respec into", and that
 * question starts from the build already allocated.
 *
 * **A snapshot is the latest one per character.** The API stores history but exposes only the most
 * recent (`GET /characters`), so this lists one entry each rather than pretending to offer more. A
 * snapshot can also be stale by design — a lagging level on the characters screen is the dedupe
 * working — so each option says when it was taken instead of implying it is live.
 */
export function BuildSource({
  source,
  vocation,
  vocations,
  characters,
  characterId,
  level,
  onSourceChange,
  onVocationChange,
  onCharacterChange,
  onLevelChange,
}: BuildSourceProps) {
  const withSnapshots = characters.filter((character) => character.snapshot !== null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Start from</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-[auto_1fr_auto]">
        <fieldset
          className="border-input flex h-9 items-center gap-0 self-end rounded-md border p-0.5"
          aria-label="Build source"
        >
          <Button
            type="button"
            size="sm"
            variant={source === 'new' ? 'default' : 'ghost'}
            aria-pressed={source === 'new'}
            onClick={() => onSourceChange('new')}
          >
            Create new
          </Button>
          <Button
            type="button"
            size="sm"
            variant={source === 'snapshot' ? 'default' : 'ghost'}
            aria-pressed={source === 'snapshot'}
            disabled={withSnapshots.length === 0}
            onClick={() => onSourceChange('snapshot')}
          >
            From snapshot
          </Button>
        </fieldset>

        {source === 'new' ? (
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground text-xs">Vocation</span>
            <Select
              value={vocation}
              onValueChange={(value) => onVocationChange(value as PlannerVocation)}
            >
              <SelectTrigger aria-label="Vocation">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {vocations.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground text-xs">Character</span>
            <Select
              value={characterId ?? ''}
              onValueChange={(value) => {
                const character = withSnapshots.find((each) => each.gameId === value);

                if (character !== undefined) onCharacterChange(character);
              }}
            >
              <SelectTrigger aria-label="Character">
                <SelectValue placeholder="Pick a character" />
              </SelectTrigger>
              <SelectContent>
                {withSnapshots.map((character) => (
                  <SelectItem key={character.gameId} value={character.gameId}>
                    {character.name} — {character.vocation} lvl {character.snapshot?.level}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {withSnapshots.length === 0 && (
              <span className="text-muted-foreground text-xs">
                No characters have been synced yet.
              </span>
            )}
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground text-xs">Level</span>
          <input
            type="number"
            min={1}
            className="border-input bg-background text-foreground h-9 w-24 rounded-md border px-3 py-1"
            value={level}
            aria-label="Level"
            onChange={(event) => onLevelChange(Math.max(1, Number(event.target.value)))}
          />
        </label>
      </CardContent>
    </Card>
  );
}
