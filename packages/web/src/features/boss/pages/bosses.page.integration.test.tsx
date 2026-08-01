import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithQuery } from '@/test/render.setup';
import { server } from '../../../../vitest.setup';
import {
  aBoss,
  aBossCatalog,
  aLonelyBoss,
  bossesErrorHandler,
  bossesHandler,
} from '../mocks/boss.mock';
import { BossesPage } from './bosses.page';

/** The card the boss's name heads, so a per-card assertion cannot match a sibling card. */
async function cardFor(name: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name, level: 2 });
  const card = heading.closest('li');

  if (card === null) throw new Error(`No card rendered for ${name}`);

  return card;
}

describe('BossesPage', () => {
  it('renders one card per boss, in the order the API returned them', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderWithQuery(<BossesPage />);

    const headings = await screen.findAllByRole('heading', { level: 2 });

    expect(headings.map((heading) => heading.textContent)).toEqual([
      'Shadowpelt',
      'Grand Master Oberon',
    ]);
  });

  it('shows a boss’s stats, rarity, resists and dealt elements on its card', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderWithQuery(<BossesPage />);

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

    renderWithQuery(<BossesPage />);

    const card = await cardFor('Grand Master Oberon');

    expect(within(card).getByText('base 60,000 × 4.5')).toBeInTheDocument();
  });

  it('renders no summons row on a boss that summons nothing, and one on a boss that does', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderWithQuery(<BossesPage />);

    const oberon = await cardFor('Grand Master Oberon');
    const shadowpelt = await cardFor('Shadowpelt');

    expect(within(oberon).getByText('Summons (up to 4)')).toBeInTheDocument();
    expect(within(oberon).getByText('Falcon Knight')).toBeInTheDocument();
    expect(within(shadowpelt).queryByText(/Summons/)).not.toBeInTheDocument();
  });

  it('shows the head of the loot list in the order the API sent it, without re-sorting', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderWithQuery(<BossesPage />);

    const card = await cardFor('Grand Master Oberon');
    const rows = within(card).getAllByRole('row').slice(1);

    expect(rows.map((row) => within(row).getAllByRole('cell')[0]?.textContent)).toEqual([
      'falcon shield',
      'falcon coif',
      'falcon escutcheon',
      'gold token',
    ]);
  });

  it('expands to the full loot table and collapses back', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aBoss()] })));

    renderWithQuery(<BossesPage />);

    const card = await cardFor('Grand Master Oberon');
    await userEvent.click(within(card).getByRole('button', { name: 'Show all 5 drops' }));

    expect(within(card).getByText('gold coin')).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'Show rarest only' }));

    expect(within(card).queryByText('gold coin')).not.toBeInTheDocument();
  });

  it('renders no dealt-elements row for the one boss that declares no abilities', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [aLonelyBoss({ deals: [] })] })));

    renderWithQuery(<BossesPage />);

    const card = await cardFor('Shadowpelt');

    expect(within(card).queryByText('Deals')).not.toBeInTheDocument();
  });

  it('surfaces a failing catalog instead of rendering an empty grid', async () => {
    server.use(bossesErrorHandler());

    renderWithQuery(<BossesPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load bosses');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('says so when nothing has been seeded, rather than spinning', async () => {
    server.use(bossesHandler(aBossCatalog({ bosses: [] })));

    renderWithQuery(<BossesPage />);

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

    renderWithQuery(<BossesPage />);
    await userEvent.type(await screen.findByLabelText('Search'), 'ober');

    expect(shownNames()).toEqual(['Grand Master Oberon']);
  });

  it('matches an item deep in the loot list, past the drops the card shows', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderWithQuery(<BossesPage />);
    await userEvent.type(await screen.findByLabelText('Search'), 'gold coin');

    expect(shownNames()).toEqual(['Grand Master Oberon']);
    // The match came from the full list, not from anything rendered on the collapsed card.
    expect(screen.queryByRole('cell', { name: 'gold coin' })).not.toBeInTheDocument();
  });

  it('narrows by a dealt element, and matches either of two', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderWithQuery(<BossesPage />);
    await userEvent.click(await screen.findByLabelText('death'));

    expect(shownNames()).toEqual(['Shadowpelt']);

    await userEvent.click(screen.getByLabelText('holy'));

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('reorders by resistance against the picked element, dropping nobody', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderWithQuery(<BossesPage />);
    await userEvent.selectOptions(await screen.findByLabelText('Softest to'), 'ice');

    // Oberon resists ice at +30 and is still listed — after the boss that does not.
    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('reverses the order on the direction toggle and highlights the sorted element', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderWithQuery(<BossesPage />);
    await userEvent.selectOptions(await screen.findByLabelText('Softest to'), 'fire');

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
    expect(screen.getAllByLabelText('fire resistance')[0]).toHaveClass('font-semibold');

    await userEvent.click(screen.getByRole('button', { name: 'Least resistant first' }));

    expect(shownNames()).toEqual(['Grand Master Oberon', 'Shadowpelt']);
  });

  it('applies the level cap alongside an active element sort', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderWithQuery(<BossesPage />);
    await userEvent.selectOptions(await screen.findByLabelText('Softest to'), 'fire');
    await userEvent.type(screen.getByLabelText('Level at most'), '50');

    expect(shownNames()).toEqual(['Shadowpelt']);
  });

  it('restores level order when the element sort is cleared', async () => {
    server.use(bossesHandler(aSortableCatalog()));

    renderWithQuery(<BossesPage />);
    const sort = await screen.findByLabelText('Softest to');
    await userEvent.selectOptions(sort, 'fire');
    await userEvent.click(screen.getByRole('button', { name: 'Least resistant first' }));

    expect(shownNames()).toEqual(['Grand Master Oberon', 'Shadowpelt']);

    await userEvent.selectOptions(sort, '');

    expect(shownNames()).toEqual(['Shadowpelt', 'Grand Master Oberon']);
  });

  it('states an empty result rather than rendering a blank grid', async () => {
    server.use(bossesHandler(aBossCatalog()));

    renderWithQuery(<BossesPage />);
    await userEvent.type(await screen.findByLabelText('Search'), 'no such boss');

    expect(screen.getByText('No boss matches that search.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });
});
