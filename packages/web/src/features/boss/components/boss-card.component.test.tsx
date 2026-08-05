import type { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { aMonsterSprite, aSpriteManifest } from '@/shared/hooks/sprite-manifest.mock';
import { SPRITE_MANIFEST_QUERY_KEY } from '@/shared/hooks/use-sprite-manifest.hook';
import { renderWithQuery } from '@/test/render.setup';

import { aBoss, aLonelyBoss } from '../mocks/boss.mock';
import { BossCard } from './boss-card.component';

const SPRITE_HOST = 'https://baiakidle.com/api/things';

/** The three keys this card asks for, as the live manifest carries them. */
const bossManifest = aSpriteManifest({
  monsters: {
    grand_master_oberon: aMonsterSprite({ file: 'outfit/1043.png?v=4' }),
    falcon_knight: aMonsterSprite({ file: 'outfit/1044.png?v=4' }),
    falcon_paladin: aMonsterSprite({ file: 'outfit/1045.png?v=4' }),
  },
});

function withManifest(manifest = bossManifest) {
  return (client: QueryClient) => client.setQueryData(SPRITE_MANIFEST_QUERY_KEY, manifest);
}

/** jsdom re-serialises `background-image` with the URL quoted, so expectations are built the same way. */
function backgroundUrl(path: string): string {
  return `url("${SPRITE_HOST}/${path}")`;
}

/** Sprites are decorative, so they are found by their background rather than by role. */
function spriteBackgrounds(container: HTMLElement): string[] {
  return [...container.querySelectorAll('span[aria-hidden="true"]')]
    .map((element) => (element as HTMLElement).style.backgroundImage)
    .filter((background) => background !== '');
}

describe('BossCard', () => {
  it('renders the boss sprite from its gameKey, not from its display name', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    expect(spriteBackgrounds(container)).toContain(backgroundUrl('outfit/1043.png?v=4'));
    // The name the manifest is keyed by never reaches the screen.
    expect(screen.queryByText('grand_master_oberon')).not.toBeInTheDocument();
  });

  it('renders a sprite for each summon, from each summon’s gameKey', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    const backgrounds = spriteBackgrounds(container);

    expect(backgrounds).toContain(backgroundUrl('outfit/1044.png?v=4'));
    expect(backgrounds).toContain(backgroundUrl('outfit/1045.png?v=4'));
  });

  it('keeps every name as text beside its sprite', () => {
    renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    expect(screen.getByRole('heading', { name: 'Grand Master Oberon' })).toBeInTheDocument();
    expect(screen.getByText('Falcon Knight')).toBeInTheDocument();
    expect(screen.getByText('Falcon Paladin')).toBeInTheDocument();
  });

  it('renders the card intact when the manifest does not carry the boss', () => {
    const { container } = renderWithQuery(
      // A manifest with every other monster in it, but not this boss.
      <BossCard boss={aBoss()} />,
      withManifest(aSpriteManifest()),
    );

    expect(spriteBackgrounds(container)).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Grand Master Oberon' })).toBeInTheDocument();
    expect(screen.getByText('Falcon Knight')).toBeInTheDocument();
  });

  it('renders no summon sprites and no summons row on a boss that summons nothing', () => {
    const { container } = renderWithQuery(
      <BossCard boss={aLonelyBoss({ summons: [], summonCount: null })} />,
      withManifest(),
    );

    expect(screen.queryByText(/^Summons/)).not.toBeInTheDocument();
    // Only the boss's own slot is rendered — the card asks for exactly one sprite.
    expect(container.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(1);
  });

  it('leaves the loot table as text — item sprites are not this task’s', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    expect(screen.getByText('falcon shield')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});
