import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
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

describe('CharactersPage', () => {
  it('shows each character with its latest snapshot', async () => {
    server.use(
      charactersHandler([
        aCharacter(),
        aCharacter({ gameId: '43', name: 'Nyra', vocation: 'druid' }),
      ]),
    );

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Finorio' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nyra' })).toBeInTheDocument();

    const finorio = screen.getByRole('article', { name: 'Finorio character state' });
    expect(within(finorio).getByText(/Knight/)).toBeInTheDocument();
    expect(within(finorio).getByText(/level 120/)).toBeInTheDocument();
    expect(within(finorio).getByText('crystal_sword')).toBeInTheDocument();
    expect(within(finorio).getByText('legendary')).toBeInTheDocument();
    expect(within(finorio).getByText(/Crit Chance/)).toBeInTheDocument();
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

    const talent = await screen.findByRole('region', { name: 'Talent' });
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

    expect(await screen.findByText('Imbuements: none applied')).toBeInTheDocument();
  });
});
