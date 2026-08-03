import { useState } from 'react';

import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
interface BuildImportProps {
  /** Set while a paste is being decoded, so the box cannot be submitted twice. */
  isImporting: boolean;
  /** The API's own message when it refused a code. */
  importError: string | undefined;
  onImportCode: (code: string) => void;
}

/**
 * Loading a build from an exported code.
 *
 * Export has always emitted a `BT1-` code and nothing could read one back, so a build left the app
 * and never returned. This closes that loop. Starting from a character you play is the *other* way
 * in, and it lives on the "Start from" card at the top — that is a decision about where a session
 * begins, not a thing you reach for halfway through.
 *
 * **Nothing here parses a code.** The screen posts the string and applies whatever the API decodes —
 * vocation, level and ranks together. `planner-calculation.architecture.test.ts` fails the build on
 * a `BT1-` literal in this folder precisely so a "quick client-side check" cannot creep in.
 */
export function BuildImport({ isImporting, importError, onImportCode }: BuildImportProps) {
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
      </CardContent>
    </Card>
  );
}
