import type { QueryClient } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { aMonsterSprite, aSpriteManifest } from '@/shared/hooks/sprite-manifest.mock';
import { SPRITE_MANIFEST_QUERY_KEY } from '@/shared/hooks/use-sprite-manifest.hook';
import { renderWithQuery } from '@/test/render.setup';

import { aBoss, aLonelyBoss, aLootItem } from '../mocks/boss.mock';
import { BossCard } from './boss-card.component';

/** The catalog as the card takes it: deduped items indexed by the key a loot row names. */
const itemsByKey = new Map([['falcon shield', aLootItem()]]);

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

/** The scrolling drop list, named so the resist and summon lists on the same card are not caught. */
function dropList(): HTMLElement {
  return screen.getByRole('list', { name: 'Drops' });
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

  it('renders every drop, with nothing left behind an expand control', () => {
    const boss = aBoss();

    renderWithQuery(<BossCard boss={boss} />, withManifest());

    expect(within(dropList()).getAllByRole('listitem')).toHaveLength(boss.loot.length);
    // `gold coin` is the last of five — under the old four-row cut it needed a click to appear.
    expect(itemSources()).toContain(`${SPRITE_HOST}/object/3031.png?v=4`);
    expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show rarest/ })).not.toBeInTheDocument();
  });

  it('lists the drops in the order the API sent them, rarest first', () => {
    renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    const names = within(dropList())
      .getAllByRole('listitem')
      .map((row) => row.textContent);

    expect(names).toEqual([
      'falcon shield',
      'falcon coif',
      'falcon escutcheon',
      'gold token',
      'gold coin',
    ]);
  });

  it('keeps the row to the item name — no percentage, no max amount, no table', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    // Both numbers are on the DTO and both belong to the hover card: a column of them repeated
    // down 65 rows crowds out the names, which are what the list is scanned for.
    expect(screen.queryByText('0.6%')).not.toBeInTheDocument();
    expect(screen.queryByText('65.3%')).not.toBeInTheDocument();
    // `gold coin` carries a `maxAmount` of 100.
    expect(screen.queryByText('100')).not.toBeInTheDocument();
    expect(container.querySelector('table')).toBeNull();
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

describe('BossCard drop details', () => {
  it('opens a hover card with the item’s details on the drop it resolves', async () => {
    renderWithQuery(<BossCard boss={aBoss()} itemsByKey={itemsByKey} />, withManifest());

    await userEvent.hover(screen.getByText('falcon shield'));

    // The detail panel names the same item and adds what the row could not fit.
    expect(await screen.findByText('legendary')).toBeInTheDocument();
    expect(screen.getByText('Protect Physical')).toBeInTheDocument();
  });

  it('leaves a drop the catalog does not carry as a plain row', async () => {
    renderWithQuery(<BossCard boss={aBoss()} itemsByKey={itemsByKey} />, withManifest());

    await userEvent.hover(screen.getByText('gold coin'));

    expect(screen.getByText('gold coin')).toBeInTheDocument();
    expect(screen.queryByText('Protect Physical')).not.toBeInTheDocument();
  });

  it('dismisses the panel when the drop list scrolls under it', async () => {
    renderWithQuery(<BossCard boss={aBoss()} itemsByKey={itemsByKey} />, withManifest());

    await userEvent.hover(screen.getByText('falcon shield'));
    expect(await screen.findByText('legendary')).toBeInTheDocument();

    // Radix anchors the panel to its trigger, so without this it slides up the screen with the row.
    fireEvent.scroll(dropList());

    await waitFor(() => expect(screen.queryByText('legendary')).not.toBeInTheDocument());
  });

  it('renders every drop as a row even with no catalog at all', () => {
    const boss = aBoss();

    renderWithQuery(<BossCard boss={boss} />, withManifest());

    expect(within(dropList()).getAllByRole('listitem')).toHaveLength(boss.loot.length);
  });
});

/**
 * jsdom has no layout, so none of this measures a pixel. What it can hold is the *contract* the
 * equal-height rule is made of: the height is a property of the card rather than of the boss's
 * data, there is no state that lifts it, and the loot list is the one region allowed to scroll.
 */
describe('BossCard height', () => {
  function cardElement(container: HTMLElement): HTMLElement {
    const card = container.querySelector('[data-slot="card"]');

    if (card === null) throw new Error('No card rendered');

    return card as HTMLElement;
  }

  it('gives a five-drop card and a one-drop card the same fixed height', () => {
    const many = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());
    const withFiveDrops = cardElement(many.container).className;

    many.unmount();

    const few = renderWithQuery(
      <BossCard boss={aLonelyBoss({ summons: [], summonCount: null })} />,
      withManifest(),
    );

    expect(withFiveDrops).toContain('h-[42rem]');
    expect(cardElement(few.container).className).toContain('h-[42rem]');
    // Not a floor the taller card can grow past — a fixed height, which is what stops the stagger.
    expect(withFiveDrops).not.toContain('min-h-[');
  });

  it('scrolls the drops and nothing else', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    const scrollers = [...container.querySelectorAll('[class*="overflow-y-auto"]')];

    expect(scrollers).toEqual([dropList()]);
  });

  it('keeps the card min-w-0 so a long item name cannot push the grid', () => {
    const { container } = renderWithQuery(<BossCard boss={aBoss()} />, withManifest());

    // Without `min-w-0` a grid item defaults to `min-width: auto`, and the widest drop row would
    // push the card — and the page body — past the viewport instead of truncating inside it.
    expect(cardElement(container).className).toContain('min-w-0');
  });
});
