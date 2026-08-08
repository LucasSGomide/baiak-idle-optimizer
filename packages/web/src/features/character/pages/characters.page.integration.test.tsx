import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { aSpriteManifest, spriteManifestHandler } from '@/shared/hooks/sprite-manifest.mock';

import { server } from '../../../../vitest.setup';
import { aCharacter, anEquipmentPiece, aSnapshot, aSnapshotRun } from '../mocks/character.mock';
import {
  charactersErrorHandler,
  charactersHandler,
  snapshotErrorHandler,
  snapshotHandler,
} from '../mocks/character.mock';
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
  it('renders both snapshot timestamps, in local time, from the API response', async () => {
    server.use(
      charactersHandler([
        aCharacter({
          snapshot: aSnapshot({
            capturedAt: '2026-01-01T12:30:00.000Z',
            lastSeenAt: '2026-01-03T08:15:00.000Z',
          }),
        }),
      ]),
    );

    renderPage();

    const finorio = await screen.findByRole('article', { name: 'Finorio character state' });
    // TZ is pinned to America/Sao_Paulo (UTC-3) in vite.config.ts, so these differ from the UTC
    // instants the API served — which is what proves the conversion happened.
    expect(within(finorio).getByText('build since 01/01/2026-09:30')).toBeInTheDocument();
    expect(within(finorio).getByText('last seen 03/01/2026-05:15')).toBeInTheDocument();
  });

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
    expect(within(finorio).queryByText('crystal sword')).not.toBeInTheDocument();
    expect(within(finorio).getByText('1 equipped')).toBeInTheDocument();

    await openDetailOf(finorio);

    expect(within(finorio).getByRole('button', { name: 'crystal sword' })).toBeInTheDocument();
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

  describe('sync button', () => {
    /** Renders the page with the list already settled, then presses Sync. */
    async function renderAndSync() {
      renderPage();
      await screen.findByRole('article');
      await userEvent.setup().click(screen.getByRole('button', { name: 'Sync from game' }));
    }

    it('renders the counts the API returned, unchanged', async () => {
      server.use(charactersHandler([aCharacter()]));
      server.use(snapshotHandler(aSnapshotRun({ seen: 4, inserted: 3, deduplicated: 1 })));

      await renderAndSync();

      expect(await screen.findByText('4 seen')).toBeInTheDocument();
      expect(screen.getByText('3 inserted')).toBeInTheDocument();
      expect(screen.getByText('1 unchanged')).toBeInTheDocument();
    });

    it('invalidates the characters query, so the list re-renders with the refreshed data', async () => {
      server.use(charactersHandler([aCharacter({ snapshot: aSnapshot({ level: 120 }) })]));
      server.use(snapshotHandler(aSnapshotRun()));

      renderPage();
      expect(await screen.findByText('level 120')).toBeInTheDocument();

      // What the refetch after the sync will find.
      server.use(charactersHandler([aCharacter({ snapshot: aSnapshot({ level: 121 }) })]));
      await userEvent.setup().click(screen.getByRole('button', { name: 'Sync from game' }));

      expect(await screen.findByText('level 121')).toBeInTheDocument();
    });

    it('names BAIAK_TOKEN on a 401 rather than reporting a generic failure', async () => {
      server.use(charactersHandler([aCharacter()]));
      server.use(snapshotErrorHandler(401));

      await renderAndSync();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('BAIAK_TOKEN');
      expect(alert).toHaveTextContent('baiak-idle-token');
    });

    it('reports a game API failure on a 502, distinct from the token message', async () => {
      server.use(charactersHandler([aCharacter()]));
      server.use(snapshotErrorHandler(502));

      await renderAndSync();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('The game API did not answer');
      expect(alert).not.toHaveTextContent('BAIAK_TOKEN');
    });
  });
});

describe('CharactersPage sprites', () => {
  const SPRITE_HOST = 'https://baiakidle.com/api/things';

  it('renders equipment sprites from the manifest the game serves, fetched independently of the snapshot', async () => {
    const requested: string[] = [];
    server.events.on('request:start', ({ request }) => requested.push(request.url));
    server.use(
      charactersHandler([aCharacter()]),
      spriteManifestHandler(aSpriteManifest({ items: { 'crystal sword': 'object/7449.png?v=4' } })),
    );

    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Show snapshot detail' }));

    const sprite = await screen.findByAltText('', { exact: true });

    expect(sprite).toHaveAttribute('src', `${SPRITE_HOST}/object/7449.png?v=4`);
    // Two separate origins, two separate requests — the manifest is not proxied through our API.
    expect(requested.some((url) => url.includes('/manifest.json'))).toBe(true);
    expect(requested.some((url) => url.startsWith('http://localhost:3000'))).toBe(true);
  });
});
