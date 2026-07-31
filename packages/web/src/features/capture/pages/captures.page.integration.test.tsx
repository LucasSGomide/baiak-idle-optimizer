import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '../../../../vitest.setup';
import { renderRouteTree } from '@/test/render.setup';
import { captureRouteTree } from '../mocks/capture-route.mock';
import type { Capture } from '../types/capture.type';
import { aCapture, aFlaggedCapture } from '../mocks/capture.mock';
import {
  captureDeleteErrorHandler,
  captureRenameErrorHandler,
  capturesErrorHandler,
  capturesHandler,
} from '../mocks/capture.mock';

/** Each row links to its report, so the list needs the route tree to render at all. */
function renderPage() {
  return renderRouteTree(captureRouteTree(), '/captures');
}

describe('CapturesPage', () => {
  it('names each run by its label, falling back to the hunt when it was never named', async () => {
    server.use(
      capturesHandler([
        aCapture({ id: 1, name: 'respec A — full magic' }),
        aCapture({ id: 2, name: null, huntName: 'Glooth Bandits' }),
      ]),
    );

    renderPage();

    const table = await screen.findByRole('table');
    const named = within(table).getByRole('row', { name: /Troll Cave capture/ });
    expect(within(named).getAllByRole('cell')[0]).toHaveTextContent('respec A — full magic');
    const unnamed = within(table).getByRole('row', { name: /Glooth Bandits capture/ });
    expect(within(unnamed).getAllByRole('cell')[0]).toHaveTextContent('Glooth Bandits');
  });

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

describe('CapturesPage — naming a run', () => {
  /**
   * A run is often only explicable once its numbers are in, so the label is editable here as well
   * as at record time in the userscript panel.
   */
  it('renames a capture and shows the new name once the list re-reads', async () => {
    const stored = [aCapture({ id: 7, name: null })];
    const requests: unknown[] = [];
    server.use(
      http.get('*/captures', () => HttpResponse.json(stored)),
      http.patch('*/captures/:id/name', async ({ request, params }) => {
        requests.push({ id: params['id'], body: await request.json() });
        stored[0] = aCapture({ id: 7, name: 'respec A' });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Name for/ }), 'respec A');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('respec A')).toBeInTheDocument();
    expect(requests).toEqual([{ id: '7', body: { name: 'respec A' } }]);
  });

  it('surfaces a failed rename and leaves the previous name on screen', async () => {
    server.use(
      capturesHandler([aCapture({ id: 7, name: 'respec A' })]),
      captureRenameErrorHandler(),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Name for/ }), ' rewritten');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    // The client's own message, which names the route and the status — more use to the operator
    // than a generic "could not rename", which is only the fallback when there is nothing better.
    expect(await screen.findByRole('alert')).toHaveTextContent('PATCH /captures/7/name failed');
    // The row still reads what the database holds — the screen never claims the refused rename.
    const table = screen.getByRole('table');
    expect(within(table).queryByText('respec A rewritten')).not.toBeInTheDocument();
  });
});

describe('CapturesPage — deleting a run', () => {
  /** Irreversible and cascading to ~34k rows, so nothing is requested until it is confirmed. */
  it('asks for confirmation, naming the capture, and issues no request yet', async () => {
    const requests: string[] = [];
    server.use(
      capturesHandler([aCapture({ id: 7, name: 'respec A' })]),
      http.delete('*/captures/:id', ({ params }) => {
        requests.push(String(params['id']));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    expect(screen.getByRole('alertdialog', { name: 'Delete respec A' })).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it('leaves the row alone and issues no request when the confirmation is cancelled', async () => {
    const requests: string[] = [];
    server.use(
      capturesHandler([aCapture({ id: 7, name: 'respec A' })]),
      http.delete('*/captures/:id', ({ params }) => {
        requests.push(String(params['id']));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(requests).toEqual([]);
    expect(screen.getByRole('row', { name: /Troll Cave capture/ })).toBeInTheDocument();
  });

  it('deletes on confirmation and the row disappears once the list re-reads', async () => {
    let stored: Capture[] = [aCapture({ id: 7, name: 'respec A' })];
    server.use(
      http.get('*/captures', () => HttpResponse.json(stored)),
      http.delete('*/captures/:id', () => {
        stored = [];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.getByText('No captures have been loaded yet.')).toBeInTheDocument();
    });
  });

  it('surfaces a failed delete and leaves the row in place', async () => {
    server.use(
      capturesHandler([aCapture({ id: 7, name: 'respec A' })]),
      captureDeleteErrorHandler(),
    );
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('DELETE /captures/7 failed');
    expect(screen.getByRole('row', { name: /Troll Cave capture/ })).toBeInTheDocument();
  });
});
