import { useCharacterControllerList } from '@/api/generated/characters/characters';
import { CharacterStatePanel } from '../components/character-state-panel.component';
import { CharacterSyncButton } from '../components/character-sync-button.component';
import { useCharacterSync } from '../hooks/use-character-sync.hook';

/**
 * Standalone home for the read-only state panel. The query lives here, not in the panel, so the
 * same panel can be embedded by a planner screen that already has the character loaded.
 *
 * Sync is the one write on this screen, and it writes to our database, not to the game — it asks the
 * API to capture what the game already reports.
 */
export function CharactersPage() {
  const { data: characters, isPending, isError, error } = useCharacterControllerList();
  const sync = useCharacterSync();

  return (
    <section>
      <h1 className="text-xl font-semibold">Characters</h1>
      <p className="text-muted-foreground mt-1">
        The latest stored snapshot of every character. Read-only — nothing here writes to the game.
      </p>

      <div className="mt-4">
        <CharacterSyncButton
          onSync={sync.sync}
          isPending={sync.isPending}
          result={sync.result}
          failureMessage={sync.failureMessage}
        />
      </div>

      <div className="mt-6 space-y-4">
        {isPending && <p className="text-muted-foreground">Loading characters…</p>}

        {isError && (
          <p role="alert" className="text-destructive">
            Could not load characters: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {characters?.length === 0 && (
          <p className="text-muted-foreground">No characters have been ingested yet.</p>
        )}

        {characters?.map((character) => (
          <CharacterStatePanel key={character.gameId} character={character} />
        ))}
      </div>
    </section>
  );
}
