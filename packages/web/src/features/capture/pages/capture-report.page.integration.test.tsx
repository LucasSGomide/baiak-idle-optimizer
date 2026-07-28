import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { server } from '../../../../vitest.setup';
import {
  aCaptureReport,
  aDruid,
  aPaladin,
  aSegment,
  anEmptySegment,
} from '../mocks/capture-report.mock';
import type { CaptureReport } from '../types/capture-report.type';
import { renderCaptureRoute } from '../mocks/capture-route.harness';
import { captureReportHandler } from '../mocks/capture.msw.mock';

function renderPage(captureId: number) {
  return renderCaptureRoute(`/captures/${String(captureId)}`);
}

function serve(report: CaptureReport) {
  server.use(captureReportHandler([report]));
}

describe('CaptureReportPage', () => {
  it('renders per-character damage share and the per-element split', async () => {
    serve(aCaptureReport());

    renderPage(1);

    const boss = await screen.findByRole('region', { name: 'Boss waves' });
    expect(within(boss).getByRole('row', { name: /Finório/ })).toHaveTextContent('75.00%');
    expect(within(boss).getByText(/holy 3,000/)).toBeInTheDocument();
    expect(within(boss).getByText(/ice 1,000/)).toBeInTheDocument();
  });

  it('shows boss and trash separately, with no blended figure by default', async () => {
    serve(aCaptureReport());

    renderPage(1);

    expect(await screen.findByRole('region', { name: 'Boss waves' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Trash waves' })).toBeInTheDocument();
    // The `all` segment exists but is behind a disclosure — it is not the default view.
    expect(screen.queryByRole('region', { name: 'Whole capture' })).not.toBeVisible();
  });

  it('puts heal contribution and sustain beside damage share, in one view', async () => {
    serve(aCaptureReport());

    renderPage(1);

    const boss = await screen.findByRole('region', { name: 'Boss waves' });
    const druidRow = within(boss).getByRole('row', { name: /Nihilus/ });

    // The druid's 25% damage share is only half the story; the heal share and restored mana that
    // justify the build are on the same row.
    expect(druidRow).toHaveTextContent('25.00%');
    expect(druidRow).toHaveTextContent('100.00%');
    expect(druidRow).toHaveTextContent('4,000');
  });

  it('labels every crit figure as disputed while leaving the measured value alone', async () => {
    serve(aCaptureReport());

    renderPage(1);

    const boss = await screen.findByRole('region', { name: 'Boss waves' });
    expect(within(boss).getByRole('row', { name: /Finório/ })).toHaveTextContent(
      '3.00% (disputed)',
    );
    expect(within(boss).getByRole('row', { name: /Nihilus/ })).toHaveTextContent(
      '2.00% (disputed)',
    );
    expect(screen.getByText(/bonuses panel disagrees/)).toBeInTheDocument();
  });

  it('renders an unknown ratio as an em dash rather than 0%', async () => {
    serve(
      aCaptureReport({
        segments: [anEmptySegment('boss'), aSegment('trash'), aSegment('all')],
      }),
    );

    renderPage(1);

    const boss = await screen.findByRole('region', { name: 'Boss waves' });
    const row = within(boss).getByRole('row', { name: /Finório/ });

    expect(row).not.toHaveTextContent('0.00%');
    expect(within(boss).getAllByText('—').length).toBeGreaterThan(0);
  });

  it('shows the heterogeneity reason and the instant the state changed', async () => {
    serve(
      aCaptureReport({
        isHeterogeneous: true,
        reason: 'levelup',
        heterogeneousAt: '2026-01-01T12:22:00.000Z',
      }),
    );

    renderPage(1);

    expect(await screen.findByText(/someone levelled up mid-capture/)).toBeInTheDocument();
    expect(screen.getByText(/2026-01-01 12:22 UTC/)).toBeInTheDocument();
  });

  it('renders a not-found state for a capture id nothing was loaded for', async () => {
    serve(aCaptureReport({ id: 1 }));

    renderPage(404);

    expect(await screen.findByRole('alert')).toHaveTextContent('No report for this capture');
  });

  it('renders characters the API returned in the order it returned them', async () => {
    serve(
      aCaptureReport({
        segments: [
          aSegment('boss', { characters: [aDruid(), aPaladin()] }),
          aSegment('trash'),
          aSegment('all'),
        ],
      }),
    );

    renderPage(1);

    const boss = await screen.findByRole('region', { name: 'Boss waves' });
    const rows = within(boss).getAllByRole('row').slice(1);

    expect(rows[0]).toHaveTextContent('Nihilus');
    expect(rows[1]).toHaveTextContent('Finório');
  });
});
