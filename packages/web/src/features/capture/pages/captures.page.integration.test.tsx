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
function renderPage(initialEntry = '/captures') {
  return renderRouteTree(captureRouteTree(), initialEntry);
}

/** Rename and Delete live behind the row's ⋯ trigger. */
async function openMenu() {
  await userEvent.click(await screen.findByRole('button', { name: /Actions for/ }));
}

/** More captures than one page holds, each identifiable by its hunt. */
function manyCaptures(count: number): Capture[] {
  return Array.from({ length: count }, (_, index) =>
    aCapture({ id: index + 1, huntName: `Hunt ${String(index + 1)}` }),
  );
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
    expect(within(flagged).getByRole('status')).toHaveTextContent('level up');

    const homogeneous = within(table).getByRole('row', { name: /Troll Cave capture/ });
    expect(within(homogeneous).queryByRole('status')).not.toBeInTheDocument();
    expect(within(homogeneous).getByText('1h 58m')).toBeInTheDocument();
    expect(within(homogeneous).getByText('118–120')).toBeInTheDocument();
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

    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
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

    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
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

    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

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

    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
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

    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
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

    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    // The dialog stays open over its own error rather than closing and losing it.
    expect(await screen.findByRole('alert')).toHaveTextContent('DELETE /captures/7 failed');

    // The modal hides the table from the accessibility tree, so the row is checked once it closes.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('row', { name: /Troll Cave capture/ })).toBeInTheDocument();
  });
});

/**
 * The table only ever grows, so it pages — and the page lives in the URL rather than in component
 * state, which is what makes coming back from a report land where the user left.
 */
describe('CapturesPage — paging', () => {
  it('shows the first ten captures at the default page size', async () => {
    server.use(capturesHandler(manyCaptures(25)));

    renderPage();

    const table = await screen.findByRole('table');
    // One header row plus ten captures.
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    expect(within(table).getByRole('row', { name: /Hunt 1 capture/ })).toBeInTheDocument();
    expect(within(table).queryByRole('row', { name: /Hunt 11 capture/ })).not.toBeInTheDocument();
  });

  it('writes the page into the URL when the user moves forward', async () => {
    server.use(capturesHandler(manyCaptures(25)));
    const { router } = renderPage();

    await screen.findByRole('table');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ page: 2 });
    });
    expect(screen.getByRole('row', { name: /Hunt 11 capture/ })).toBeInTheDocument();
  });

  it('opens on the page and size the URL asks for', async () => {
    server.use(capturesHandler(manyCaptures(60)));

    renderPage('/captures?page=2&pageSize=25');

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(26);
    expect(within(table).getByRole('row', { name: /Hunt 26 capture/ })).toBeInTheDocument();
  });

  it('returns to the first page when the page size changes', async () => {
    server.use(capturesHandler(manyCaptures(60)));
    const { router } = renderPage('/captures?page=3');

    await screen.findByRole('table');
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(screen.getByRole('option', { name: '25' }));

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ pageSize: 25 });
    });
    expect(screen.getByRole('row', { name: /Hunt 1 capture/ })).toBeInTheDocument();
  });

  it('clamps a page past the end rather than showing an empty table', async () => {
    server.use(capturesHandler(manyCaptures(12)));

    renderPage('/captures?page=9');

    const table = await screen.findByRole('table');
    // The last page holds the two captures that spill past the first ten.
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByRole('row', { name: /Hunt 11 capture/ })).toBeInTheDocument();
  });
});

/**
 * The filters narrow what is already loaded — nothing refetches — and live in the URL beside the
 * page, so a filtered view survives a trip into a report and back.
 */
describe('CapturesPage — filtering', () => {
  it('narrows the table to what the search matches, and says so in the URL', async () => {
    server.use(
      capturesHandler([
        aCapture({ id: 1, name: 'respec A', huntName: 'Troll Cave' }),
        aCapture({ id: 2, name: null, huntName: 'Glooth Bandits' }),
      ]),
    );
    const { router } = renderPage();

    await screen.findByRole('table');
    await userEvent.type(screen.getByRole('searchbox', { name: /Search/ }), 'glooth');

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ search: 'glooth' });
    });
    const table = screen.getByRole('table');
    expect(within(table).getByRole('row', { name: /Glooth Bandits capture/ })).toBeInTheDocument();
    expect(
      within(table).queryByRole('row', { name: /Troll Cave capture/ }),
    ).not.toBeInTheDocument();
  });

  it('opens already filtered when the URL says so', async () => {
    server.use(
      capturesHandler([
        aCapture({ id: 1, huntName: 'Troll Cave' }),
        aCapture({ id: 2, name: 'Ferumbras', kind: 'boss_run', huntName: null }),
      ]),
    );

    renderPage('/captures?kinds=boss_run');

    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByRole('row', { name: /Boss run capture/ })).toBeInTheDocument();
  });

  it('returns to the first page when a filter changes', async () => {
    server.use(capturesHandler(manyCaptures(25)));
    const { router } = renderPage('/captures?page=3');

    await screen.findByRole('table');
    await userEvent.type(screen.getByRole('searchbox', { name: /Search/ }), 'Hunt 1');

    await waitFor(() => {
      expect(router.state.location.search).toEqual({ search: 'Hunt 1' });
    });
    // Hunt 1 and Hunt 1x — the first page of the matches, not page 3 of nothing.
    expect(screen.getByRole('row', { name: /Hunt 1 capture/ })).toBeInTheDocument();
  });

  it('says nothing matched rather than showing an empty table', async () => {
    server.use(capturesHandler([aCapture({ id: 1, huntName: 'Troll Cave' })]));

    renderPage('/captures?search=nothing-matches-this');

    expect(await screen.findByText('No capture matches this filter.')).toBeInTheDocument();
  });
});

/**
 * The row *is* the capture: it opens on click, and the name carries the real link so the keyboard
 * and "open in a new tab" still work. Everything interactive inside it must stay put.
 */
describe('CapturesPage — the row', () => {
  it('renders the trimmed column set, with Version and without Started', async () => {
    server.use(capturesHandler([aCapture({ id: 1, userscriptVersion: '2.7.0' })]));

    renderPage();

    const table = await screen.findByRole('table');
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers).toEqual([
      'Name',
      'Hunt',
      'Duration',
      'Party levels',
      'State',
      'Version',
      'Actions',
    ]);
  });

  it('shows the recorder generation, and a dash for a capture that predates it', async () => {
    server.use(
      capturesHandler([
        aCapture({ id: 1, huntName: 'Troll Cave', userscriptVersion: '2.7.0' }),
        aCapture({ id: 2, huntName: 'Glooth Bandits', userscriptVersion: null }),
      ]),
    );

    renderPage();

    const table = await screen.findByRole('table');
    const recorded = within(table).getByRole('row', { name: /Troll Cave capture/ });
    expect(within(recorded).getByText('2.7.0')).toBeInTheDocument();
    const older = within(table).getByRole('row', { name: /Glooth Bandits capture/ });
    expect(within(older).getByText('-')).toBeInTheDocument();
  });

  it('leaves the hunt as plain text now that the row itself opens the capture', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));

    renderPage();

    await screen.findByRole('table');
    // The name is the row's one link; the hunt is not a second destination.
    expect(screen.queryByRole('link', { name: 'Troll Cave' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'respec A' })).toHaveAttribute('href', '/captures/7');
  });

  it('opens the capture when the row is clicked anywhere else', async () => {
    server.use(capturesHandler([aCapture({ id: 7 })]));
    const { router } = renderPage();

    const table = await screen.findByRole('table');
    await userEvent.click(within(table).getByText('1h 58m'));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/captures/7');
    });
  });

  it('does not navigate when a row action is used', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));
    const { router } = renderPage();

    await screen.findByRole('table');
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));

    expect(router.state.location.pathname).toBe('/captures');
    expect(screen.getByRole('textbox', { name: /Name for/ })).toBeInTheDocument();
  });

  it('does not navigate when the delete confirmation is opened', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));
    const { router } = renderPage();

    await screen.findByRole('table');
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    expect(router.state.location.pathname).toBe('/captures');
    expect(screen.getByRole('alertdialog', { name: 'Delete respec A' })).toBeInTheDocument();
  });

  it('does not navigate while the rename editor is being used', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));
    const { router } = renderPage();

    await screen.findByRole('table');
    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Name for/ }), ' rewritten');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(router.state.location.pathname).toBe('/captures');
  });
});

/**
 * Rename and Delete sit behind a `⋯` trigger rather than as two always-visible buttons. The menu,
 * the dialog and the rename editor all live inside a row that opens the capture on click, so the
 * thing worth proving is that none of them navigates.
 */
describe('CapturesPage — the row action menu', () => {
  it('hides Rename and Delete behind a single trigger', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));

    renderPage();

    await screen.findByRole('table');
    expect(screen.queryByRole('menuitem', { name: 'Rename' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();

    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
  });

  it('does not navigate when the menu is opened', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));
    const { router } = renderPage();

    await openMenu();

    expect(router.state.location.pathname).toBe('/captures');
  });

  it('puts focus in the name input when Rename is picked, and saves on Enter', async () => {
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
    const { router } = renderPage();

    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));

    const input = screen.getByRole('textbox', { name: /Name for/ });
    await waitFor(() => {
      expect(input).toHaveFocus();
    });

    await userEvent.keyboard('respec A{Enter}');

    expect(requests).toEqual([{ id: '7', body: { name: 'respec A' } }]);
    expect(router.state.location.pathname).toBe('/captures');
  });

  it('cancels the rename on Escape, leaving the stored name', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));

    renderPage();

    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
    await userEvent.type(screen.getByRole('textbox', { name: /Name for/ }), ' rewritten');
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('textbox', { name: /Name for/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'respec A' })).toBeInTheDocument();
  });

  it('returns focus to the trigger once the delete dialog is dismissed', async () => {
    server.use(capturesHandler([aCapture({ id: 7, name: 'respec A' })]));

    renderPage();

    await openMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Actions for/ })).toHaveFocus();
    });
  });
});
