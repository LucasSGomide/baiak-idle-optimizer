import { screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderRouteTree } from '@/test/render.setup';
import { server } from '../../../../vitest.setup';
import {
  aCaptureDiff,
  aDelta,
  aDruidDelta,
  aPaladinDelta,
  aSegmentDiff,
  captureDiffHandler,
} from '../mocks/capture-diff.mock';
import { captureRouteTree } from '../mocks/capture-route.mock';
import { aCapture, capturesErrorHandler, capturesHandler } from '../mocks/capture.mock';
import type { CaptureDiff } from '../types/capture-diff.type';

/**
 * The deltas are the API's now, so these serve a diff payload rather than two reports. What is
 * asserted here is what the screen does with one — formatting, expansion and the warnings — never
 * the arithmetic, which is pinned in `packages/api`.
 */
function serve(diff: CaptureDiff) {
  server.use(captureDiffHandler(diff), capturesHandler([aCapture({ id: 1 }), aCapture({ id: 2 })]));
}

function renderDiff(before: number, after: number) {
  return renderRouteTree(
    captureRouteTree(),
    `/captures/compare?before=${String(before)}&after=${String(after)}`,
  );
}

/** Per-character rows are behind expansion; this is what puts a segment's rows on screen. */
async function openCharactersOf(label: string) {
  await userEvent.setup().click(screen.getByRole('button', { name: `Show ${label} characters` }));

  return screen.getByRole('region', { name: `${label} diff` });
}

describe('CaptureDiffPage', () => {
  it('asks for two captures rather than diffing against nothing', async () => {
    serve(aCaptureDiff());

    renderRouteTree(captureRouteTree(), '/captures/compare?before=1');

    expect(await screen.findByText('Pick two captures to compare.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Boss waves diff' })).not.toBeInTheDocument();
  });

  it('renders one collapsible segment per segment once the diff loads', async () => {
    serve(aCaptureDiff());

    renderDiff(1, 2);

    const boss = await screen.findByRole('region', { name: 'Boss waves diff' });
    expect(within(boss).getByRole('button', { name: 'Show Boss waves characters' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Trash waves diff' })).toBeInTheDocument();
    // Boss and trash stay separate — there is no blended diff at all.
    expect(screen.queryByRole('region', { name: 'Whole capture diff' })).not.toBeInTheDocument();
  });

  it('renders its segments trash first and boss last, whatever order the API sent', async () => {
    // The API sends boss first; run order is trash then boss, and that is a render decision.
    serve(aCaptureDiff());

    renderDiff(1, 2);

    const trash = await screen.findByRole('region', { name: 'Trash waves diff' });
    const boss = screen.getByRole('region', { name: 'Boss waves diff' });

    expect(trash.compareDocumentPosition(boss) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps per-character delta rows out of the DOM until a segment is opened', async () => {
    serve(aCaptureDiff());

    renderDiff(1, 2);

    await screen.findByRole('region', { name: 'Boss waves diff' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    const boss = await openCharactersOf('Boss waves');

    expect(within(boss).getByRole('table')).toBeInTheDocument();
    expect(within(boss).getByRole('row', { name: /Finório/ })).toBeInTheDocument();
  });

  it('renders per-character deltas from the served diff', async () => {
    serve(
      aCaptureDiff({
        segments: [
          aSegmentDiff('boss', {
            characters: [
              aPaladinDelta({ damageShare: aDelta(0.75, 0.8), critRate: aDelta(0.03, 0.05) }),
              aDruidDelta(),
            ],
          }),
          aSegmentDiff('trash'),
        ],
      }),
    );

    renderDiff(1, 2);
    await screen.findByRole('region', { name: 'Boss waves diff' });
    const boss = await openCharactersOf('Boss waves');

    const paladin = within(boss).getByRole('row', { name: /Finório/ });
    expect(paladin).toHaveTextContent('75.00% → 80.00%');
    expect(paladin).toHaveTextContent('+5.00%');
    expect(paladin).toHaveTextContent('3.00% → 5.00%');
    expect(within(boss).getByText(/xp per hour/)).toBeInTheDocument();
  });

  it('carries improvement and regression on a badge, not on colour alone', async () => {
    serve(
      aCaptureDiff({
        segments: [
          aSegmentDiff('boss', {
            characters: [aPaladinDelta({ damageShare: aDelta(0.75, 0.8) }), aDruidDelta()],
          }),
          aSegmentDiff('trash'),
        ],
      }),
    );

    renderDiff(1, 2);
    await screen.findByRole('region', { name: 'Boss waves diff' });
    const boss = await openCharactersOf('Boss waves');

    const paladin = within(boss).getByRole('row', { name: /Finório/ });
    expect(within(paladin).getByText('+5.00%')).toHaveAttribute('data-slot', 'badge');
  });

  it('headlines rate deltas rather than raw totals', async () => {
    serve(
      aCaptureDiff({
        segments: [
          aSegmentDiff('boss', {
            // Twice the damage over twice the window is no improvement, and the API says so by
            // sending an unchanged rate.
            characters: [aPaladinDelta({ damagePerHour: aDelta(1000, 1000) })],
          }),
          aSegmentDiff('trash'),
        ],
      }),
    );

    renderDiff(1, 2);
    await screen.findByRole('region', { name: 'Boss waves diff' });
    const boss = await openCharactersOf('Boss waves');

    expect(within(boss).getByRole('row', { name: /Finório/ })).toHaveTextContent(
      '1,000/h → 1,000/h',
    );
  });

  it('shows every comparability warning the API sent', async () => {
    serve(
      aCaptureDiff({
        warnings: [
          'Before capture is flagged: its party state changed mid-run.',
          'Different hunts — Troll Cave vs Glooth Bandit.',
          'Different party — Finório, Nihilus vs Finório.',
        ],
      }),
    );

    renderDiff(1, 2);

    const warnings = await screen.findByRole('status', { name: 'Comparability warnings' });
    expect(warnings).toHaveTextContent('Before capture is flagged');
    expect(warnings).toHaveTextContent('Different hunts');
    expect(warnings).toHaveTextContent('Different party');
  });

  it('marks a character present in only one capture as added or removed', async () => {
    serve(
      aCaptureDiff({
        segments: [
          aSegmentDiff('boss', {
            characters: [
              aPaladinDelta(),
              aDruidDelta({
                presence: 'removed',
                damageShare: { before: 0.25, after: null, delta: null },
              }),
            ],
          }),
          aSegmentDiff('trash'),
        ],
      }),
    );

    renderDiff(1, 2);
    await screen.findByRole('region', { name: 'Boss waves diff' });
    const boss = await openCharactersOf('Boss waves');

    expect(within(boss).getByRole('row', { name: /Nihilus/ })).toHaveTextContent('removed');
  });

  it('renders an unknown delta as a dash and keeps the disputed-crit caveat', async () => {
    serve(
      aCaptureDiff({
        segments: [
          aSegmentDiff('boss', {
            characters: [aPaladinDelta({ critRate: { before: null, after: 0.03, delta: null } })],
          }),
          aSegmentDiff('trash'),
        ],
      }),
    );

    renderDiff(1, 2);
    await screen.findByRole('region', { name: 'Boss waves diff' });
    const boss = await openCharactersOf('Boss waves');

    const paladin = within(boss).getByRole('row', { name: /Finório/ });
    expect(paladin).toHaveTextContent('— → 3.00%');
    expect(paladin).toHaveTextContent('(disputed)');
  });

  it('surfaces a failing diff request instead of rendering half a diff', async () => {
    server.use(
      capturesErrorHandler(),
      http.get('*/captures/diff', () => HttpResponse.json({ message: 'boom' }, { status: 500 })),
    );

    renderDiff(1, 2);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load both reports.');
    expect(screen.queryByRole('region', { name: 'Boss waves diff' })).not.toBeInTheDocument();
  });
});
