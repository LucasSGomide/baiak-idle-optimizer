import { HttpResponse, http } from 'msw';

import { environment } from '@/config/environment.config';

import type { MonsterSprite, SpriteManifest } from './use-sprite-manifest.hook';

/**
 * Builders for the game's sprite manifest. Typed as the hook's own contract, so a change to the
 * shape breaks the fixtures at compile time.
 *
 * The values are real: `troll` and `amazon` are copied from the live manifest, including
 * `amazon`'s mask, which is the case the component has to ignore rather than render.
 */

/** Troll: the common shape — 9 frames, 4 directions, 64×64, no mask. */
export function aMonsterSprite(overrides: Partial<MonsterSprite> = {}): MonsterSprite {
  return {
    file: 'outfit/15.png?v=4',
    frameW: 64,
    frameH: 64,
    directions: 4,
    frames: 9,
    walkStart: 1,
    durations: [0, 300, 300, 300, 300, 300, 300, 300, 300],
    ...overrides,
  };
}

export function aSpriteManifest(overrides: Partial<SpriteManifest> = {}): SpriteManifest {
  return {
    items: {
      bow: 'object/3350.png?v=4',
      'wand of vortex': 'object/3074.png?v=4',
      'falcon shield': 'object/25382.png?v=4',
      ...overrides.items,
    },
    monsters: {
      troll: aMonsterSprite(),
      // One of the 100 that ship a mask, and one of the 5 whose frames are 32×32 rather than 64×64.
      amazon: aMonsterSprite({ file: 'outfit/137.png?v=4', mask: 'outfit/137_mask.png?v=4' }),
      rat: aMonsterSprite({ file: 'outfit/21.png?v=4', frameW: 32, frameH: 32 }),
      ...overrides.monsters,
    },
  };
}

export function spriteManifestHandler(manifest: SpriteManifest = aSpriteManifest()) {
  return http.get(`${environment.spriteBaseUrl}/manifest.json`, () => HttpResponse.json(manifest));
}

export function spriteManifestErrorHandler() {
  return http.get(`${environment.spriteBaseUrl}/manifest.json`, () =>
    HttpResponse.json({ message: 'nope' }, { status: 500 }),
  );
}
