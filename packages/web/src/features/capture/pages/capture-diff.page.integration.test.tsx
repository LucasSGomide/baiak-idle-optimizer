import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { server } from '../../../../vitest.setup';
import { aCaptureReport, aDruid, aPaladin, aSegment } from '../mocks/capture-report.mock';
import type { CaptureReport } from '../types/capture-report.type';
import { renderCaptureRoute } from '../mocks/capture-route.harness';
import { aCapture } from '../mocks/capture.mock';
import { captureReportHandler, capturesHandler } from '../mocks/capture.msw.mock';

function serve(reports: CaptureReport[]) {
  server.use(
    captureReportHandler(reports),
    capturesHandler(reports.map((report) => aCapture({ id: report.id }))),
  );
}

function renderDiff(before: number, after: number) {
  return renderCaptureRoute(`/captures/compare?before=${String(before)}&after=${String(after)}`);
}

describe('CaptureDiffPage', () => {
  it('renders per-character deltas from two MSW-backed reports', async () => {
    serve([
      aCaptureReport({ id: 1 }),
      aCaptureReport({
        id: 2,
        segments: [
          aSegment('boss', {
            characters: [aPaladin({ damageShare: 0.8, critRate: 0.05 }), aDruid({ healShare: 1 })],
          }),
          aSegment('trash'),
          aSegment('all'),
        ],
      }),
    ]);

    renderDiff(1, 2);

    const boss = await screen.findByRole('region', { name: 'Boss waves diff' });
    const paladin = within(boss).getByRole('row', { name: /Finório/ });

    expect(paladin).toHaveTextContent('75.00% → 80.00%');
    expect(paladin).toHaveTextContent('(+5.00%)');
    expect(paladin).toHaveTextContent('3.00% → 5.00%');
    expect(within(boss).getByText(/xp per hour/)).toBeInTheDocument();
  });

  it('keeps boss and trash in separate views rather than one blended diff', async () => {
    serve([aCaptureReport({ id: 1 }), aCaptureReport({ id: 2 })]);

    renderDiff(1, 2);

    expect(await screen.findByRole('region', { name: 'Boss waves diff' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Trash waves diff' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Whole capture diff' })).not.toBeInTheDocument();
  });

  it('headlines rate deltas when the two captures have different durations', async () => {
    serve([
      aCaptureReport({
        id: 1,
        segments: [
          aSegment('boss', { durationMs: 3_600_000, characters: [aPaladin({ damage: 1000 })] }),
          aSegment('trash'),
          aSegment('all', { durationMs: 3_600_000 }),
        ],
      }),
      aCaptureReport({
        id: 2,
        segments: [
          aSegment('boss', { durationMs: 7_200_000, characters: [aPaladin({ damage: 2000 })] }),
          aSegment('trash'),
          aSegment('all', { durationMs: 7_200_000 }),
        ],
      }),
    ]);

    renderDiff(1, 2);

    const boss = await screen.findByRole('region', { name: 'Boss waves diff' });

    // Twice the damage over twice the window is no improvement, and the headline must say so.
    expect(within(boss).getByRole('row', { name: /Finório/ })).toHaveTextContent(
      '1,000/h → 1,000/h',
    );
  });

  it('shows a comparability warning for a flagged capture, a hunt change and a roster change', async () => {
    serve([
      aCaptureReport({
        id: 1,
        isHeterogeneous: true,
        huntName: 'Troll Cave',
        segments: [
          aSegment('boss'),
          aSegment('trash'),
          aSegment('all', { characters: [aPaladin(), aDruid()] }),
        ],
      }),
      aCaptureReport({
        id: 2,
        huntName: 'Glooth Bandit',
        segments: [
          aSegment('boss'),
          aSegment('trash'),
          aSegment('all', { characters: [aPaladin()] }),
        ],
      }),
    ]);

    renderDiff(1, 2);

    const warnings = await screen.findByRole('status', { name: 'Comparability warnings' });
    expect(warnings).toHaveTextContent('Before capture is flagged');
    expect(warnings).toHaveTextContent('Different hunts');
    expect(warnings).toHaveTextContent('Different party');
  });

  it('marks a character present in only one capture as added or removed', async () => {
    serve([
      aCaptureReport({
        id: 1,
        segments: [
          aSegment('boss', { characters: [aPaladin(), aDruid()] }),
          aSegment('trash'),
          aSegment('all', { characters: [aPaladin(), aDruid()] }),
        ],
      }),
      aCaptureReport({
        id: 2,
        segments: [
          aSegment('boss', { characters: [aPaladin()] }),
          aSegment('trash'),
          aSegment('all', { characters: [aPaladin()] }),
        ],
      }),
    ]);

    renderDiff(1, 2);

    const boss = await screen.findByRole('region', { name: 'Boss waves diff' });
    expect(within(boss).getByRole('row', { name: /Nihilus/ })).toHaveTextContent('removed');
  });

  it('renders an unknown delta as a dash and keeps the disputed-crit caveat', async () => {
    serve([
      aCaptureReport({
        id: 1,
        segments: [
          aSegment('boss', { characters: [aPaladin({ critRate: null })] }),
          aSegment('trash'),
          aSegment('all'),
        ],
      }),
      aCaptureReport({ id: 2 }),
    ]);

    renderDiff(1, 2);

    const boss = await screen.findByRole('region', { name: 'Boss waves diff' });
    const paladin = within(boss).getByRole('row', { name: /Finório/ });

    expect(paladin).toHaveTextContent('— → 3.00%');
    expect(paladin).toHaveTextContent('(disputed)');
  });

  it('asks for two captures rather than diffing against nothing', async () => {
    serve([aCaptureReport({ id: 1 })]);

    renderCaptureRoute('/captures/compare?before=1');

    expect(await screen.findByText('Pick two captures to compare.')).toBeInTheDocument();
  });
});
