import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  aMonsterSprite,
  aSpriteManifest,
  spriteManifestHandler,
} from '@/shared/hooks/sprite-manifest.mock';
import { renderRouteTree } from '@/test/render.setup';
import { server } from '../../../../vitest.setup';
import {
  aBoss,
  aBossCatalog,
  aLonelyBoss,
  aLootCoin,
  aLootItem,
  bossesErrorHandler,
  bossesHandler,
} from '../mocks/boss.mock';
import { bossRouteTree } from '../mocks/boss-route.mock';

/** The page reads its filters off the URL, so it needs its route mounted to render at all. */
function renderPage(initialEntry = '/bosses') {
  return renderRouteTree(bossRouteTree(), initialEntry);
}

/** The card the boss's name heads, so a per-card assertion cannot match a sibling card. */
async function cardFor(name: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name, level: 2 });
  const card = heading.closest('li');

  if (card === null) throw new Error(`No card rendered for ${name}`);

  return card;
}

const SPRITE_HOST = 'https://baiakidle.com/api/things';

/** jsdom re-serialises `background-image` with the URL quoted. */
function SPRITE(path: string): string {
  return `url("${SPRITE_HOST}/${path}")`;
}

/** The sprite backgrounds rendered inside one card — decorative, so not reachable by role. */
function spritesIn(card: HTMLElement): string[] {
  return [...card.querySelectorAll('span[aria-hidden="true"]')]
    .map((element) => (element as HTMLElement).style.backgroundImage)
    .filter((background) => background !== '');
}

/**
 * Both filters are Radix dropdowns rendered in a portal and mounted only while open, so an option
 * cannot be reached until the trigger is clicked — see `shared/ui/select.tsx` for why the native
 * `<select>` they replaced had to go.
 */
async function openDeals(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Deals' }));
}

async function openSort(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Softest to' }));
}

async function pickElement(element: string): Promise<void> {
  await userEvent.click(screen.getByRole('menuitemcheckbox', { name: element }));
}

/** The list stays open across ticks, so anything outside it needs the menu dismissed first. */
async function closeMenu(): Promise<void> {
  await userEvent.keyboard('{Escape}');
}

describe('BossesPage', () => {
  it('renders one card per boss, in the order the API returned them', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();

    const headings = await screen.findAllByRole('heading', { level: 2 });

    expect(headings.map((heading) => heading.textContent)).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
  });

  it('shows a boss’s stats, rarity, resists and dealt elements on its card', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderPage();

    const card = await cardFor('Grand Master Oberon');

    expect(within(card).getByText('Archfoe')).toBeInTheDocument();
    expect(within(card).getByText('Level 100+')).toBeInTheDocument();
    expect(within(card).getByText('270,000')).toBeInTheDocument();
    expect(within(card).getByText('30,000')).toBeInTheDocument();
    expect(within(card).getByText('400–900')).toBeInTheDocument();
    expect(within(card).getAllByLabelText(/resistance$/)).toHaveLength(7);
    expect(
      within(within(card).getByLabelText('Dealt elements')).getByText('holy'),
    ).toBeInTheDocument();
  });

  it('labels effective HP as derived rather than as a figure the game states', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderPage();

    const card = await cardFor('Grand Master Oberon');

    expect(within(card).getByText('base 60,000 × 4.5')).toBeInTheDocument();
  });

  it('renders no summons row on a boss that summons nothing, and one on a boss that does', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();

    const oberon = await cardFor('Grand Master Oberon');
    const shadowpelt = await cardFor('Shadowpelt');

    expect(within(oberon).getByText('Summons (up to 4)')).toBeInTheDocument();
    expect(within(oberon).getByText('Falcon Knight')).toBeInTheDocument();
    expect(within(shadowpelt).queryByText(/Summons/)).not.toBeInTheDocument();
  });

  it('shows the whole loot list in the order the API sent it, without re-sorting', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderPage();

    const card = await cardFor('Grand Master Oberon');
    const drops = within(card).getByRole('list', { name: 'Drops' });
    const rows = within(drops).getAllByRole('listitem');

    expect(rows.map((row) => row.textContent)).toEqual([
      'falcon shield',
      'falcon coif',
      'falcon escutcheon',
      'gold token',
      'gold coin',
    ]);
    expect(within(card).queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
  });

  it('resolves a drop against the response’s item catalog on hover', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderPage();

    const card = await cardFor('Grand Master Oberon');
    await userEvent.hover(within(card).getByText('falcon shield'));

    // `items` ships once for the whole response; the row carries only the key it is looked up by.
    expect(await screen.findByText('legendary')).toBeInTheDocument();
    expect(screen.getByText('Protect Physical')).toBeInTheDocument();
  });

  it('renders no dealt-elements row for the one boss that declares no abilities', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aLonelyBoss({ deals: [] })] })));

    renderPage();

    const card = await cardFor('Shadowpelt');

    expect(within(card).queryByText('Deals')).not.toBeInTheDocument();
  });

  it('surfaces a failing catalog instead of rendering an empty grid', async () => {
    server.use(bossesErrorHandler());

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load bosses');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('says so when nothing has been seeded, rather than spinning', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [] })));

    renderPage();

    expect(await screen.findByText('No bosses have been seeded yet.')).toBeInTheDocument();
  });
});

/** Boss names on screen, in the order the grid renders them. */
function shownNames(): (string | null)[] {
  return screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
}

describe('BossesPage controls', () => {
  /** Oberon resists ice and is neutral to fire; Shadowpelt is soft to fire, neutral to ice. */
  function aSortableCatalog() {
    return aBossCatalog({
      bosses: [
        aLonelyBoss({
          resists: [
            { element: 'physical', value: 0 },
            { element: 'energy', value: 0 },
            { element: 'earth', value: 0 },
            { element: 'fire', value: -25 },
            { element: 'ice', value: 0 },
            { element: 'holy', value: 0 },
            { element: 'death', value: 0 },
          ],
        }),
        aBoss({
          resists: [
            { element: 'physical', value: 0 },
            { element: 'energy', value: 0 },
            { element: 'earth', value: 0 },
            { element: 'fire', value: 0 },
            { element: 'ice', value: 30 },
            { element: 'holy', value: 0 },
            { element: 'death', value: 0 },
          ],
        }),
      ],
    });
  }

  it('filters the grid by a partial boss name, case insensitively', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await userEvent.type(await screen.findByLabelText('Search'), 'ober');

    expect(shownNames()).toEqual(['Grand Master Oberon']);
  });

  it('matches an item deep in the loot list, past the drops the card shows', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await userEvent.type(await screen.findByLabelText('Search'), 'gold coin');

    expect(shownNames()).toEqual(['Grand Master Oberon']);
    // The match came from the full list, not from anything rendered on the collapsed card.
    expect(screen.queryByRole('cell', { name: 'gold coin' })).not.toBeInTheDocument();
  });

  it('narrows by a dealt element, and matches either of two', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await openDeals();
    await pickElement('death');

    expect(shownNames()).toEqual(['Shadowpelt']);

    // The list stays open across ticks, so the second element needs no second open.
    await pickElement('holy');

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('drops an element filter when its option is unticked', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await openDeals();
    await pickElement('death');

    expect(shownNames()).toEqual(['Shadowpelt']);

    await pickElement('death');

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('offers no level cap', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await screen.findByLabelText('Search');

    expect(screen.queryByLabelText('Level at most')).not.toBeInTheDocument();
  });

  it('reorders by resistance against the picked element, dropping nobody', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderPage();
    await openSort();
    await pickElement('ice');

    // Oberon resists ice at +30 and is still listed — after the boss that does not.
    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('reorders again by the lower of two picked elements', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderPage();
    await openSort();
    await pickElement('ice');

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);

    // Adding fire makes Oberon's best case its neutral 0 and Shadowpelt's its −25, so the gap
    // widens rather than closing — the order holds and the ranking key is the lower of the pair.
    await pickElement('fire');

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('reverses the order on the direction toggle and highlights every sorted element', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderPage();
    await openSort();
    await pickElement('fire');
    await pickElement('ice');
    await closeMenu();

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
    expect(screen.getAllByLabelText('fire resistance')[0]).toHaveClass('font-semibold');
    expect(screen.getAllByLabelText('ice resistance')[0]).toHaveClass('font-semibold');
    expect(screen.getAllByLabelText('holy resistance')[0]).not.toHaveClass('font-semibold');

    await userEvent.click(screen.getByRole('button', { name: 'Least resistant first' }));

    expect(shownNames()).toEqual(['Grand Master Oberon', 'Shadowpelt']);
  });

  it('restores level order and hides the direction toggle when the sort is cleared', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderPage();
    await openSort();
    await pickElement('fire');
    await closeMenu();
    await userEvent.click(screen.getByRole('button', { name: 'Least resistant first' }));

    expect(shownNames()).toEqual(['Grand Master Oberon', 'Shadowpelt']);

    await openSort();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear' }));
    await closeMenu();

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
    expect(screen.queryByRole('button', { name: /resistant first/ })).not.toBeInTheDocument();
  });

  it('lays the grid out one column deep at the base and three at the large breakpoint', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    const card = await cardFor('Shadowpelt');
    const grid = card.parentElement;

    // jsdom applies no media queries, so the breakpoints are asserted as the contract they are:
    // the classes that declare them. There is no row-alignment class any more — the card carries
    // its own fixed height, so there is no expanded sibling left to stretch a row to.
    expect(grid?.className).toContain('grid-cols-1');
    expect(grid?.className).toContain('md:grid-cols-2');
    expect(grid?.className).toContain('lg:grid-cols-3');
    expect(grid?.className).not.toContain('items-start');
  });

  it('renders a filtered grid on first paint from the URL alone, controls included', async () => {
    server.use(bossesHandler(aBossCatalog()));

    // The same URL the test below proves the controls write — a reload of it restores this grid.
    renderPage('/bosses?search=ober&deals=holy');

    await waitFor(() => {
      expect(shownNames()).toEqual(['Grand Master Oberon']);
    });
    expect(await screen.findByLabelText('Search')).toHaveValue('ober');
    expect(screen.getByRole('button', { name: 'Deals' })).toHaveTextContent('holy');
  });

  it('writes a control change into the URL, and nothing a default already says', async () => {
    server.use(bossesHandler(aBossCatalog()));

    const { router } = renderPage();
    await userEvent.type(await screen.findByLabelText('Search'), 'ober');
    await openDeals();
    await pickElement('holy');

    // The keys the reload test above starts from — the round trip is the two together. How the
    // list is encoded is the router's business; both its own form and a bare `deals=holy` parse.
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ search: 'ober', deals: ['holy'] });
    });

    await userEvent.clear(screen.getByLabelText('Search'));

    // A default drops back out rather than being written down, so an unfiltered grid is a bare URL.
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ deals: ['holy'] });
    });
  });

  it('states an empty result rather than rendering a blank grid', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await userEvent.type(await screen.findByLabelText('Search'), 'no such boss');

    expect(screen.getByText('No boss matches that search.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});

describe('BossesPage filter drawer', () => {
  async function openDrawer(): Promise<void> {
    await userEvent.click(await screen.findByRole('button', { name: /^Filters/ }));
  }

  async function typeLevels(least?: string, most?: string): Promise<void> {
    if (least !== undefined) await userEvent.type(screen.getByLabelText('At least'), least);
    if (most !== undefined) await userEvent.type(screen.getByLabelText('At most'), most);
  }

  it('closes on a click outside itself, on the overlay', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await openDrawer();

    const overlay = document.querySelector('[data-slot="sheet-overlay"]');

    if (overlay === null) throw new Error('The drawer rendered no overlay to click');

    await userEvent.click(overlay);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('starts closed, opens from the trigger, and closes on Escape', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await screen.findByLabelText('Search');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openDrawer();

    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  /**
   * Straight off the DOM rather than by role: the drawer is modal, so Radix hides the whole page
   * behind it from the accessibility tree while it is open — which is the point, and also what
   * makes `shownNames()` see nothing but the drawer.
   */
  function shownCardCount(): number {
    return document.querySelectorAll('ul.grid > li').length;
  }

  it('changes neither the grid nor the URL until Apply is pressed', async () => {
    server.use(bossesHandler(aBossCatalog()));

    const { router } = renderPage();
    await openDrawer();
    await typeLevels('50');

    expect(shownCardCount()).toBe(2);
    expect(router.state.location.search).toEqual({});

    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ minLevel: 50 });
    });
    expect(shownNames()).toEqual(['Grand Master Oberon']);
  });

  it('keeps a boss sitting exactly on either end of the range', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await openDrawer();
    // Shadowpelt unlocks at 5 and Oberon at 100 — both ends are their own boss.
    await typeLevels('5', '100');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('counts every value picked on the trigger badge', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await openDrawer();
    await typeLevels('50', '200');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByRole('button', { name: 'Filters 2' })).toBeInTheDocument();
  });

  it('empties the drawer and the grid in one action on Clear', async () => {
    server.use(bossesHandler(aBossCatalog()));

    const { router } = renderPage();
    await openDrawer();
    await typeLevels('50');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(shownNames()).toEqual(['Grand Master Oberon']);

    await openDrawer();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    // Cleared and committed in the same press — the boxes are empty and so is the URL.
    expect(screen.getByLabelText('At least')).toHaveValue(null);
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    expect(shownCardCount()).toBe(2);

    await userEvent.keyboard('{Escape}');

    expect(await screen.findByRole('button', { name: 'Filters' })).toBeInTheDocument();
  });

  it('leaves the on-page search instant, with no Apply to press', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderPage();
    await userEvent.type(await screen.findByLabelText('Search'), 'ober');

    expect(shownNames()).toEqual(['Grand Master Oberon']);
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
  });
});

describe('BossesPage drop filtering', () => {
  /** Oberon drops a knight's shield and a druid rod; Shadowpelt drops one herb nobody can hold. */
  function aDroppableCatalog() {
    return aBossCatalog({
      bosses: [
        aLonelyBoss({
          loot: [{ itemKey: 'shadow herb', chance: 2_000, dropPercent: 2, maxAmount: null }],
        }),
        aBoss({
          loot: [
            { itemKey: 'falcon shield', chance: 600, dropPercent: 0.6, maxAmount: null },
            { itemKey: 'falcon rod', chance: 700, dropPercent: 0.7, maxAmount: null },
          ],
        }),
      ],
      items: [
        aLootItem(),
        aLootItem({
          gameKey: 'falcon rod',
          slot: 'weapon',
          itemTypes: ['rod'],
          vocs: ['druid'],
          wt: 'wand',
        }),
        aLootCoin({ gameKey: 'shadow herb' }),
      ],
    });
  }

  async function pickInDrawer(group: string, option: string): Promise<void> {
    await userEvent.click(await screen.findByRole('button', { name: /^Filters/ }));
    await userEvent.click(await screen.findByRole('button', { name: group }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: option }));
    await userEvent.keyboard('{Escape}');
  }

  it('narrows both the grid and each card’s drop list once Apply is pressed', async () => {
    server.use(bossesHandler(aDroppableCatalog()));

    renderPage();
    await pickInDrawer('Class', 'druid');
    await userEvent.click(await screen.findByRole('button', { name: 'Item type' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'rod' }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    // Shadowpelt's only drop is classless, so the boss goes with it.
    expect(shownNames()).toEqual(['Grand Master Oberon']);

    const card = await cardFor('Grand Master Oberon');
    const drops = within(card).getByRole('list', { name: 'Drops' });

    expect(
      within(drops)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['falcon rod']);
  });

  it('heads a narrowed drop list with what it was narrowed from', async () => {
    server.use(bossesHandler(aDroppableCatalog()));

    renderPage();

    expect(within(await cardFor('Grand Master Oberon')).getByText('Drops (2)')).toBeInTheDocument();

    await pickInDrawer('Item type', 'rod');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(
      within(await cardFor('Grand Master Oberon')).getByText('Drops (1 of 2)'),
    ).toBeInTheDocument();
  });

  it('counts each picked class and type on the badge individually', async () => {
    server.use(bossesHandler(aDroppableCatalog()));

    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /^Filters/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Class' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'druid' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'knight' }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Item type' }));
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'rod' }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }));

    // Two classes plus one type reads 3, not 2 — the badge counts values, not groups.
    expect(await screen.findByRole('button', { name: 'Filters 3' })).toBeInTheDocument();
  });
});

describe('BossesPage paging', () => {
  /** More bosses than one page holds, each identifiable by its level. */
  function aBigCatalog(count = 13) {
    return aBossCatalog({
      bosses: Array.from({ length: count }, (_, index) =>
        aLonelyBoss({
          bossId: index + 1,
          name: `Boss ${String(index + 1)}`,
          minLevel: (index + 1) * 10,
        }),
      ),
    });
  }

  it('renders one page of twelve by default, with a pager, and the rest on page 2', async () => {
    server.use(bossesHandler(aBigCatalog()));

    renderPage();

    await waitFor(() => {
      expect(shownNames()).toHaveLength(12);
    });
    const pager = screen.getByRole('navigation', { name: 'Pagination' });
    expect(within(pager).getByText('Page 1 of 2 · 13 in total')).toBeInTheDocument();

    await userEvent.click(within(pager).getByRole('button', { name: 'Next' }));

    expect(shownNames()).toEqual(['Boss 13']);
  });

  it('returns to the first page when the page size grows', async () => {
    server.use(bossesHandler(aBigCatalog(30)));

    const { router } = renderPage('/bosses?page=2');
    await userEvent.click(await screen.findByRole('combobox'));
    await userEvent.click(screen.getByRole('option', { name: '24' }));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ pageSize: 24 });
    });
    expect(shownNames()).toHaveLength(24);
  });

  it('returns to the first page on a search keystroke', async () => {
    server.use(bossesHandler(aBigCatalog()));

    const { router } = renderPage('/bosses?page=2');
    await userEvent.type(await screen.findByLabelText('Search'), 'Boss 1');

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ search: 'Boss 1' });
    });
  });

  it('renders the second page on first paint, and leaves the URL bare on the way back', async () => {
    server.use(bossesHandler(aBigCatalog()));

    const { router } = renderPage('/bosses?page=2');

    await waitFor(() => {
      expect(shownNames()).toEqual(['Boss 13']);
    });

    await userEvent.click(screen.getByRole('button', { name: 'Previous' }));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    expect(shownNames()).toHaveLength(12);
  });
});

describe('BossesPage sprites', () => {
  it('renders a sprite per boss and per summon, fetching the manifest once for the whole grid', async () => {
    let manifestRequests = 0;
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/manifest.json')) manifestRequests += 1;
    });
    server.use(
      bossesHandler(aBossCatalog()),
      spriteManifestHandler(
        aSpriteManifest({
          monsters: {
            grand_master_oberon: aMonsterSprite({ file: 'outfit/1043.png?v=4' }),
            falcon_knight: aMonsterSprite({ file: 'outfit/1044.png?v=4' }),
            falcon_paladin: aMonsterSprite({ file: 'outfit/1045.png?v=4' }),
            shadowpelt: aMonsterSprite({ file: 'outfit/1200.png?v=4' }),
          },
        }),
      ),
    );

    renderPage();

    const oberon = await cardFor('Grand Master Oberon');
    const shadowpelt = await cardFor('Shadowpelt');

    await waitFor(() => expect(spritesIn(oberon)).toContain(SPRITE('outfit/1043.png?v=4')));
    // The boss plus its two summons — the summon list is sprited too.
    expect(spritesIn(oberon)).toContain(SPRITE('outfit/1044.png?v=4'));
    expect(spritesIn(oberon)).toContain(SPRITE('outfit/1045.png?v=4'));
    expect(spritesIn(shadowpelt)).toContain(SPRITE('outfit/1200.png?v=4'));

    // 96 cards would otherwise be 96 identical requests to the game's host.
    expect(manifestRequests).toBe(1);
  });

  it('renders a card whose monster the manifest has never heard of, with no sprite', async () => {
    server.use(bossesHandler(aBossCatalog()), spriteManifestHandler(aSpriteManifest()));

    renderPage();

    const oberon = await cardFor('Grand Master Oberon');

    expect(spritesIn(oberon)).toHaveLength(0);
    expect(
      within(oberon).getByRole('heading', { name: 'Grand Master Oberon' }),
    ).toBeInTheDocument();
    expect(within(oberon).getByText('Falcon Knight')).toBeInTheDocument();
  });
});
