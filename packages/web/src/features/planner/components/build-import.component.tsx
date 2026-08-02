import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import type { PlannerCharacter } from '../types/talent-planner.type';

interface BuildImportProps {
  /** Characters with their latest snapshot, straight from the API. */
  characters: PlannerCharacter[];
  /** Set while a paste is being decoded, so the box cannot be submitted twice. */
  isImporting: boolean;
  /** The API's own message when it refused a code. */
  importError: string | undefined;
  onImportCode: (code: string) => void;
  onImportCharacter: (character: PlannerCharacter) => void;
}

/**
 * The two ways a build gets *into* the planner.
 *
 * Export has always emitted a `BT1-` code and nothing could read one back, so a build left the app
 * and never returned. The paste box closes that loop; the character action is the one that matters
 * day to day, because planning a respec against an empty tree is planning the wrong thing.
 *
 * **Nothing here parses a code.** The screen posts the string and applies whatever the API decodes —
 * vocation, level and ranks together. `planner-calculation.architecture.test.ts` fails the build on
 * a `BT1-` literal in this folder precisely so a "quick client-side check" cannot creep in.
 */
export function BuildImport({
  characters,
  isImporting,
  importError,
  onImportCode,
  onImportCharacter,
}: BuildImportProps) {
  const [code, setCode] = useState('');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Load a build</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onImportCode(code.trim());
          }}
        >
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Paste a build code</span>
            <input
              className="bg-background rounded border px-2 py-1"
              aria-label="Build code"
              value={code}
              // Deliberately not the literal code prefix: `planner-calculation.architecture.test.ts`
              // greps this folder for it, and the guard is absolute rather than nuanced.
              placeholder="Paste the exported code"
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <Button type="submit" disabled={isImporting || code.trim().length === 0}>
            {isImporting ? 'Loading…' : 'Load'}
          </Button>
        </form>

        {importError !== undefined && (
          <p role="alert" className="text-destructive text-sm">
            {importError}
          </p>
        )}

        <div className="space-y-2">
          <p className="text-muted-foreground text-xs">
            Or start from a character you have synced:
          </p>

          {characters.length === 0 && (
            <p className="text-muted-foreground text-sm">
              No characters have been synced yet, so there is nothing to load.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {characters.map((character) => (
              <CharacterButton
                key={character.gameId}
                character={character}
                onImport={onImportCharacter}
              />
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CharacterButton({
  character,
  onImport,
}: {
  character: PlannerCharacter;
  onImport: (character: PlannerCharacter) => void;
}) {
  const snapshot = character.snapshot;
  const hasTalents = snapshot !== null && snapshot.talents.length > 0;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!hasTalents}
      // A snapshot can be stale by design — a level lagging on the characters screen is the dedupe
      // working, not a bug — so the button says which one it would load rather than implying live data.
      title={
        snapshot === null
          ? `${character.name} has never been snapshotted`
          : `Snapshot taken ${snapshot.capturedAt}`
      }
      onClick={() => onImport(character)}
    >
      {character.name}
      {snapshot !== null && (
        <span className="text-muted-foreground ml-1 text-xs">lvl {snapshot.level}</span>
      )}
    </Button>
  );
}
