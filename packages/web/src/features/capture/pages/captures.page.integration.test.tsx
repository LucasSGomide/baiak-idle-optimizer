import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { server } from '../../../../vitest.setup';
import { renderRouteTree } from '@/test/render.setup';
import { captureRouteTree } from '../mocks/capture-route.mock';
import { aCapture, aFlaggedCapture } from '../mocks/capture.mock';
import { capturesErrorHandler, capturesHandler } from '../mocks/capture.mock';

/** Each row links to its report, so the list needs the route tree to render at all. */
function renderPage() {
  return renderRouteTree(captureRouteTree(), '/captures');
}

describe('CapturesPage', () => {
  it('shows one table row per capture, flagged rows included', async () => {
    server.use(
      capturesHandler([
        aCapture(),
        aFlaggedCapture({ huntName: 'Ferumbras Tomb' }),
        aCapture({ id: 3, huntName: 'Glooth Bandits', partyLevelRange: null }),
      ]),
    );

    renderPage();

    const table = await screen.findByRole('table');
    // One header row plus one row per capture.
    expect(within(table).getAllByRole('row')).toHaveLength(4);

    const flagged = within(table).getByRole('row', { name: /Ferumbras Tomb capture/ });
    expect(within(flagged).getByRole('status')).toHaveTextContent(
      'someone levelled up mid-capture',
    );

    const homogeneous = within(table).getByRole('row', { name: /Troll Cave capture/ });
    expect(within(homogeneous).queryByRole('status')).not.toBeInTheDocument();
    expect(within(homogeneous).getByText('1h 58m')).toBeInTheDocument();
    expect(within(homogeneous).getByText('party lvl 118–120')).toBeInTheDocument();
  });

  it('links each row to its own report', async () => {
    server.use(capturesHandler([aCapture({ id: 7 })]));

    renderPage();

    expect(await screen.findByRole('link', { name: 'Troll Cave' })).toHaveAttribute(
      'href',
      '/captures/7',
    );
  });

  it('says so when no capture has been loaded, rather than spinning', async () => {
    server.use(capturesHandler([]));

    renderPage();

    expect(await screen.findByText('No captures have been loaded yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Loading captures…')).not.toBeInTheDocument();
  });

  it('surfaces a failing request instead of rendering an empty page', async () => {
    server.use(capturesErrorHandler());

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load captures');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
