import { useCharacterControllerList } from '@/api/generated/characters/characters';
import { CharacterStatePanel } from '../components/character-state-panel.component';

/**
 * Standalone home for the read-only state panel. The query lives here, not in the panel, so the
 * same panel can be embedded by a planner screen that already has the character loaded.
 */
export function CharactersPage() {
  const { data: characters, isPending, isError, error } = useCharacterControllerList();

  return (
    <section>
      <h1 className="text-xl font-semibold">Characters</h1>
      <p className="text-muted-foreground mt-1">
        The latest stored snapshot of every character. Read-only — nothing here writes to the game.
      </p>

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
