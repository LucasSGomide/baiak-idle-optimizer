import { useQuery } from '@tanstack/react-query';

import { environment } from '@/config/environment.config';

/**
 * One monster's spritesheet. The game serves a single PNG holding every frame of every direction,
 * laid out frame-across and direction-down — the client bundle draws it as
 * `drawImage(img, frame * frameW, dir * frameH)`, which is why a still is a `background-position`
 * rather than a canvas.
 *
 * `mask` is deliberately unused. It is the greyscale layer the game tints with a creature's
 * `{head, body, legs, feet}` colours, and those arrive with live creature state that this app never
 * sees — so the 100 masked monsters render in their untinted base palette (roadmap 46).
 */
export interface MonsterSprite {
  readonly file: string;
  readonly frameW: number;
  readonly frameH: number;
  readonly directions: number;
  readonly frames: number;
  readonly walkStart?: number;
  readonly durations?: readonly number[];
  readonly mask?: string;
}

/**
 * The game's sprite manifest, keyed by display name — which is exactly how `item.game_key`, a
 * boss's `gameKey` and a summon's `gameKey` are keyed, so there is no id to derive and no mapping
 * table to maintain.
 *
 * `floor`, `effects` and `missiles` are in the payload too and are not modelled: nothing renders a
 * map or a spell animation.
 */
export interface SpriteManifest {
  readonly items: Readonly<Record<string, string>>;
  readonly monsters: Readonly<Record<string, MonsterSprite>>;
}

export const SPRITE_MANIFEST_QUERY_KEY = ['sprite-manifest'] as const;

/**
 * The one hand-written fetch in the package. The generated Orval client covers our own API; this is
 * a static asset on the game's host, absent from our OpenAPI document, so there is nothing to
 * generate it from (architecture-web.md, Data access).
 */
async function fetchSpriteManifest(): Promise<SpriteManifest> {
  const response = await fetch(`${environment.spriteBaseUrl}/manifest.json`);

  if (!response.ok) {
    throw new Error(`Sprite manifest request failed with HTTP ${response.status}`);
  }

  return (await response.json()) as SpriteManifest;
}

/**
 * Fetches the sprite manifest once per session.
 *
 * Every `<Sprite>` on the page calls this, which is the point: Tanstack Query dedupes them onto one
 * request by key, so a 96-card boss grid fetches the manifest once. The alternative — threading the
 * manifest down through four features as props — buys nothing and costs every call site.
 *
 * `staleTime: Infinity` matches the endpoint, which serves `cache-control: public, max-age=21600`.
 * There is nothing to revalidate within a session: sprites change when the game ships new art, and
 * a reload picks that up.
 */
export function useSpriteManifest() {
  return useQuery({
    queryKey: SPRITE_MANIFEST_QUERY_KEY,
    queryFn: fetchSpriteManifest,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
}
