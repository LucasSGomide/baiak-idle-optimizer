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
