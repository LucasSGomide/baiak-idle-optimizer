import { useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/api/client';
import {
  getCharacterControllerListQueryKey,
  useCharacterControllerSnapshot,
} from '@/api/generated/characters/characters';
import type { SnapshotCharactersResponseDto } from '@/api/generated/model';

/**
 * The failure the adapter already told us apart, said in the words that fix it. A 401 is the token
 * copied out of a browser session having expired; a 502 is the game API itself. Collapsing the two
 * into "request failed" sends you to the logs for something the API already answered.
 */
export const TOKEN_EXPIRED_MESSAGE =
  'BAIAK_TOKEN expired or is unset — re-copy localStorage["baiak-idle-token"] from a logged-in ' +
  'browser session and restart the API.';

export const GAME_API_FAILED_MESSAGE =
  'The game API did not answer. Nothing was captured; try again in a moment.';

function toFailureMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return TOKEN_EXPIRED_MESSAGE;
  if (error instanceof ApiError && error.status === 502) return GAME_API_FAILED_MESSAGE;

  return 'The snapshot request failed.';
}

export interface CharacterSyncType {
  sync: () => void;
  isPending: boolean;
  /** The counts exactly as the API returned them — nothing here derives a figure. */
  result: SnapshotCharactersResponseDto | undefined;
  failureMessage: string | undefined;
}

/**
 * Earns its file on error mapping and on the invalidation (architecture-web.md, Data access): a
 * successful run is the one thing that makes the list on screen stale.
 */
export function useCharacterSync(): CharacterSyncType {
  const queryClient = useQueryClient();

  const mutation = useCharacterControllerSnapshot<unknown>({
    mutation: {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: getCharacterControllerListQueryKey() });
      },
    },
  });

  return {
    sync: () => {
      mutation.mutate();
    },
    isPending: mutation.isPending,
    result: mutation.data,
    failureMessage: mutation.isError ? toFailureMessage(mutation.error) : undefined,
  };
}
