import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { server } from '../../../vitest.setup';
import { aCapture, aFlaggedCapture } from './capture.mock';
import { capturesErrorHandler, capturesHandler } from './capture.msw.mock';
import { CapturesPage } from './captures.page';

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return render(<CapturesPage />, { wrapper: Wrapper });
}

describe('CapturesPage', () => {
  it('shows one row per capture, flagged rows included', async () => {
    server.use(
      capturesHandler([
        aCapture(),
        aFlaggedCapture({ huntName: 'Ferumbras Tomb' }),
        aCapture({ id: 3, huntName: 'Glooth Bandits', partyLevelRange: null }),
      ]),
    );

    renderPage();

    expect(await screen.findByRole('article', { name: 'Troll Cave capture' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);

    const flagged = screen.getByRole('article', { name: 'Ferumbras Tomb capture' });
    expect(within(flagged).getByRole('status')).toHaveTextContent(
      'someone levelled up mid-capture',
    );

    const homogeneous = screen.getByRole('article', { name: 'Troll Cave capture' });
    expect(within(homogeneous).queryByRole('status')).not.toBeInTheDocument();
    expect(within(homogeneous).getByText('1h 58m')).toBeInTheDocument();
    expect(within(homogeneous).getByText('party lvl 118–120')).toBeInTheDocument();
  });

  it('says so when no capture has been loaded, rather than spinning', async () => {
    server.use(capturesHandler([]));

    renderPage();

    expect(await screen.findByText('No captures have been loaded yet.')).toBeInTheDocument();
    expect(screen.queryByText('Loading captures…')).not.toBeInTheDocument();
  });

  it('surfaces a failing request instead of rendering an empty page', async () => {
    server.use(capturesErrorHandler());

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load captures');
  });
});
