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
      <p className="mt-1 text-sm text-neutral-400">
        The latest stored snapshot of every character. Read-only — nothing here writes to the game.
      </p>

      <div className="mt-6 space-y-4">
        {isPending && <p className="text-sm text-neutral-400">Loading characters…</p>}

        {isError && (
          <p role="alert" className="text-sm text-red-400">
            Could not load characters: {error instanceof Error ? error.message : 'unknown error'}
          </p>
        )}

        {characters?.length === 0 && (
          <p className="text-sm text-neutral-400">No characters have been ingested yet.</p>
        )}

        {characters?.map((character) => (
          <CharacterStatePanel key={character.gameId} character={character} />
        ))}
      </div>
    </section>
  );
}
