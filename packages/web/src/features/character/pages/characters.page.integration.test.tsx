import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { server } from '../../../../vitest.setup';
import { aCharacter, anEquipmentPiece, aSnapshot } from '../mocks/character.mock';
import { charactersErrorHandler, charactersHandler } from '../mocks/character.msw.mock';
import { CharactersPage } from './characters.page';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return render(<CharactersPage />, { wrapper: Wrapper });
}

/** Detail is behind expansion now, so anything below the summary is asserted after this. */
async function openDetailOf(card: HTMLElement) {
  await userEvent.setup().click(within(card).getByRole('button', { name: 'Show snapshot detail' }));
}

describe('CharactersPage', () => {
  it('renders one card per character with its snapshot summary', async () => {
    server.use(
      charactersHandler([
        aCharacter(),
        aCharacter({ gameId: '43', name: 'Nyra', vocation: 'druid' }),
      ]),
    );

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Finorio' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);

    const finorio = screen.getByRole('article', { name: 'Finorio character state' });
    expect(within(finorio).getByText('Knight')).toBeInTheDocument();
    expect(within(finorio).getByText('level 120')).toBeInTheDocument();
    // Equipment is detail — the summary counts it rather than listing it.
    expect(within(finorio).queryByText('crystal_sword')).not.toBeInTheDocument();
    expect(within(finorio).getByText('1 equipped')).toBeInTheDocument();

    await openDetailOf(finorio);

    expect(within(finorio).getByRole('button', { name: 'crystal_sword' })).toBeInTheDocument();
    expect(within(finorio).getByText('legendary')).toBeInTheDocument();
  });

  it('renders the stat vector grouped by source, so a total stays explainable', async () => {
    server.use(
      charactersHandler([
        aCharacter({
          snapshot: aSnapshot({
            stats: [
              { statKey: 'critChance', value: 12, source: 'talent' },
              { statKey: 'critChance', value: 3, source: 'rarity_attr' },
              { statKey: 'attack', value: 40, source: 'item_base' },
            ],
          }),
        }),
      ]),
    );

    renderPage();

    await openDetailOf(await screen.findByRole('article'));

    const talent = screen.getByRole('region', { name: 'Talent' });
    expect(within(talent).getByText('Crit chance')).toBeInTheDocument();
    expect(within(talent).getByText('12')).toBeInTheDocument();

    const rarity = screen.getByRole('region', { name: 'Rarity attribute' });
    expect(within(rarity).getByText('Crit chance')).toBeInTheDocument();
    expect(within(rarity).getByText('3')).toBeInTheDocument();

    const itemBase = screen.getByRole('region', { name: 'Item base' });
    expect(within(itemBase).getByText('Attack')).toBeInTheDocument();

    // No imbuement stats in this vector — the group is absent rather than shown empty.
    expect(screen.queryByRole('region', { name: 'Imbuement' })).not.toBeInTheDocument();
  });

  it('renders a character with no snapshot as an empty state instead of crashing', async () => {
    server.use(charactersHandler([aCharacter({ snapshot: null })]));

    renderPage();

    expect(await screen.findByText(/No snapshot captured yet/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Finorio' })).toBeInTheDocument();
  });

  it('says so when no character has been ingested yet', async () => {
    server.use(charactersHandler([]));

    renderPage();

    expect(await screen.findByText('No characters have been ingested yet.')).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('surfaces a failing request instead of rendering an empty page', async () => {
    server.use(charactersErrorHandler());

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load characters');
  });

  it('renders equipment with no imbuements as "none applied"', async () => {
    server.use(
      charactersHandler([
        aCharacter({
          snapshot: aSnapshot({ equipment: [anEquipmentPiece({ imbuements: [] })] }),
        }),
      ]),
    );

    renderPage();

    await openDetailOf(await screen.findByRole('article'));

    expect(screen.getByText('Imbuements: none applied')).toBeInTheDocument();
  });
});
