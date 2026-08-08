import type { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { aMonsterSprite, aSpriteManifest } from '@/shared/hooks/sprite-manifest.mock';
import { SPRITE_MANIFEST_QUERY_KEY } from '@/shared/hooks/use-sprite-manifest.hook';
import { renderWithQuery } from '@/test/render.setup';

import { aBoss, aLonelyBoss } from '../mocks/boss.mock';
import { BossCard } from './boss-card.component';

const SPRITE_HOST = 'https://baiakidle.com/api/things';

/** The three keys this card asks for, as the live manifest carries them. */
const bossManifest = aSpriteManifest({
  items: {
    'falcon shield': 'object/25382.png?v=4',
    'gold coin': 'object/3031.png?v=4',
  },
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

/** Item sprites are `<img>`s; they are decorative, so they are read off the DOM rather than by role. */
function itemSources(): string[] {
  return [...document.querySelectorAll('img[data-sprite="item"]')].map(
    (image) => image.getAttribute('src') ?? '',
  );
}

/** Monster sprites are backgrounds on a span, so they are found the same structural way. */
function spriteBackgrounds(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[data-sprite="monster"]')]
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
    // Only the boss's own slot is rendered — the card asks for exactly one monster sprite.
    expect(container.querySelectorAll('[data-sprite="monster"]')).toHaveLength(1);
  });

  it('renders an item sprite on each loot row, beside the name it already showed', () => {
    renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    expect(screen.getByText('falcon shield')).toBeInTheDocument();
    expect(itemSources()).toContain(`${SPRITE_HOST}/object/25382.png?v=4`);
  });

  it('sprites the rows revealed by expanding to the full drop table', async () => {
    // `gold coin` is past the rarest-drops cut, so its sprite can only appear once expanded.
    renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    expect(itemSources()).not.toContain(`${SPRITE_HOST}/object/3031.png?v=4`);

    await userEvent.click(screen.getByRole('button', { name: /Show all/ }));

    expect(itemSources()).toContain(`${SPRITE_HOST}/object/3031.png?v=4`);
  });

  it('leaves a loot row the manifest does not carry as text alone', () => {
    const boss = aBoss({
      loot: [{ itemKey: 'cursed wood', chance: 1_000, dropPercent: 1, maxAmount: null }],
    });

    renderWithQuery(<BossCard boss={boss} />, withManifest());

    expect(screen.getByText('cursed wood')).toBeInTheDocument();
    expect(itemSources()).toHaveLength(0);
  });

  it('renders no colour-and-abbr badge in place of a missing sprite', () => {
    const boss = aBoss({
      loot: [{ itemKey: 'cursed wood', chance: 1_000, dropPercent: 1, maxAmount: null }],
    });

    renderWithQuery(<BossCard boss={boss} />, withManifest());

    // The game draws unsprited items as a coloured box with initials; this app draws nothing.
    expect(screen.queryByText('CW')).not.toBeInTheDocument();
  });
});

/**
 * jsdom has no layout, so none of this measures a pixel. What it can hold is the *contract* the
 * equal-height rule is made of: the constraint is a property of the collapsed card rather than of
 * the boss's data, it is lifted on expansion, and the classes that keep a wide drop table inside
 * its own card are still on the elements that carry them.
 */
describe('BossCard height', () => {
  function cardElement(container: HTMLElement): HTMLElement {
    const card = container.querySelector('[data-slot="card"]');

    if (card === null) throw new Error('No card rendered');

    return card as HTMLElement;
  }

  it('constrains a sparse card and a summoning one to the same collapsed height', () => {
    const withSummons = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());
    const summoning = cardElement(withSummons.container).className;

    withSummons.unmount();

    const lonely = renderWithQuery(
      <BossCard boss={aLonelyBoss({ summons: [], summonCount: null })} />,
      withManifest(),
    );

    expect(cardElement(lonely.container).className).toContain('min-h-[50rem]');
    expect(summoning).toContain('min-h-[50rem]');
  });

  it('lifts the constraint once the drop table is expanded', async () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    expect(cardElement(container).className).toContain('min-h-[50rem]');

    await userEvent.click(screen.getByRole('button', { name: /Show all \d+ drops/ }));

    expect(cardElement(container).className).not.toContain('min-h-[50rem]');
  });

  it('keeps the card min-w-0 and the drop table inside its own scroll container', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    // Without `min-w-0` a grid item defaults to `min-width: auto`, and the widest drop table would
    // push the card — and the page body — past the viewport instead of scrolling inside itself.
    expect(cardElement(container).className).toContain('min-w-0');

    const table = container.querySelector('table');
    expect(table?.parentElement?.className).toContain('overflow-x-auto');
  });
});
