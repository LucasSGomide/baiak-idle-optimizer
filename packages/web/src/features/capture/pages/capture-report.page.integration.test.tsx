import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { server } from '../../../../vitest.setup';
import {
  aCaptureReport,
  aDruid,
  aPaladin,
  aSegment,
  anEmptySegment,
} from '../mocks/capture-report.mock';
import { renderRouteTree } from '@/test/render.setup';
import { captureRouteTree } from '../mocks/capture-route.mock';
import { captureReportByIdHandler } from '../mocks/capture.mock';
import type { CaptureReport } from '../types/capture-report.type';

function renderPage(captureId: number) {
  return renderRouteTree(captureRouteTree(), `/captures/${String(captureId)}`);
}

function serve(report: CaptureReport) {
  server.use(captureReportByIdHandler([report]));
}

/** Per-character detail is behind expansion now; this is what puts it on screen. */
async function openBreakdownOf(label: string) {
  await userEvent.setup().click(screen.getByRole('button', { name: `Show ${label} breakdown` }));

  return screen.getByRole('region', { name: label });
}

describe('CaptureReportPage', () => {
  it('renders one collapsible segment per segment in the report', async () => {
    serve(aCaptureReport());

    renderPage(1);

    const boss = await screen.findByRole('region', { name: 'Boss waves' });
    expect(within(boss).getByRole('button', { name: 'Show Boss waves breakdown' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Trash waves' })).toBeInTheDocument();
  });

  it('stacks trash above boss in one column, at every breakpoint', async () => {
    serve(aCaptureReport());

    renderPage(1);

    const trash = await screen.findByRole('region', { name: 'Trash waves' });
    const boss = screen.getByRole('region', { name: 'Boss waves' });

    // A run reads in the order it happened; side by side read as a comparison of two things.
    expect(trash.compareDocumentPosition(boss) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One column at every width — no `lg:` breakpoint splits them back apart.
    const stack = trash.closest('div.flex');
    expect(stack).not.toBeNull();
    expect(stack?.className).toContain('flex-col');
    expect(stack?.className).not.toContain('grid-cols');
  });

  it('renders a lone segment full width, with no empty slot beside it', async () => {
    serve(aCaptureReport({ segments: [aSegment('trash')] }));

    renderPage(1);

    const trash = await screen.findByRole('region', { name: 'Trash waves' });

    expect(screen.queryByRole('region', { name: 'Boss waves' })).not.toBeInTheDocument();
    expect(trash.parentElement?.children).toHaveLength(1);
  });

  it('keeps the blended segment last, after both parts of the split', async () => {
    serve(aCaptureReport());

    renderPage(1);
    await screen.findByRole('region', { name: 'Boss waves' });

    const boss = screen.getByRole('region', { name: 'Boss waves' });
    const blended = screen.getByRole('button', { name: /boss and trash blended/ });

    expect(boss.compareDocumentPosition(blended) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders per-character damage share and the per-element split once opened', async () => {
    serve(aCaptureReport());

    renderPage(1);
    await screen.findByRole('region', { name: 'Boss waves' });
    const boss = await openBreakdownOf('Boss waves');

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
    expect(screen.queryByRole('region', { name: 'Whole capture' })).not.toBeInTheDocument();
  });

  it('reveals the blended whole-capture segment only when asked for it', async () => {
    serve(aCaptureReport());

    renderPage(1);
    await screen.findByRole('region', { name: 'Boss waves' });

    await userEvent.setup().click(screen.getByRole('button', { name: /boss and trash blended/ }));

    expect(screen.getByRole('region', { name: 'Whole capture' })).toBeInTheDocument();
  });

  it('puts heal contribution and sustain beside damage share, in one view', async () => {
    serve(aCaptureReport());

    renderPage(1);
    await screen.findByRole('region', { name: 'Boss waves' });
    const boss = await openBreakdownOf('Boss waves');

    // The druid's 25% damage share is only half the story; the heal share and restored mana that
    // justify the build are on the same row.
    const druidRow = within(boss).getByRole('row', { name: /Nihilus/ });
    expect(druidRow).toHaveTextContent('25.00%');
    expect(druidRow).toHaveTextContent('100.00%');
    expect(druidRow).toHaveTextContent('4,000');
  });

  it('labels every crit figure as disputed while leaving the measured value alone', async () => {
    serve(aCaptureReport());

    renderPage(1);
    await screen.findByRole('region', { name: 'Boss waves' });
    const boss = await openBreakdownOf('Boss waves');

    expect(within(boss).getByRole('row', { name: /Finório/ })).toHaveTextContent(
      '3.00% (disputed)',
    );
    expect(within(boss).getByRole('row', { name: /Nihilus/ })).toHaveTextContent(
      '2.00% (disputed)',
    );
    expect(screen.getByText('crit rate disputed')).toBeInTheDocument();
  });

  it('renders an unknown ratio as an em dash rather than 0%', async () => {
    serve(
      aCaptureReport({
        segments: [anEmptySegment('boss'), aSegment('trash'), aSegment('all')],
      }),
    );

    renderPage(1);
    await screen.findByRole('region', { name: 'Boss waves' });
    const boss = await openBreakdownOf('Boss waves');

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

    expect(await screen.findByText('someone levelled up mid-capture')).toBeInTheDocument();
    expect(screen.getByText(/2026-01-01 12:22 UTC/)).toBeInTheDocument();
  });

  it('renders a not-found state for a capture id nothing was loaded for', async () => {
    serve(aCaptureReport({ id: 1 }));

    renderPage(404);

    expect(await screen.findByRole('alert')).toHaveTextContent('No report for this capture');
    expect(screen.queryByRole('region', { name: 'Boss waves' })).not.toBeInTheDocument();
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
    await screen.findByRole('region', { name: 'Boss waves' });
    const boss = await openBreakdownOf('Boss waves');

    const rows = within(boss).getAllByRole('row').slice(1);

    expect(rows[0]).toHaveTextContent('Nihilus');
    expect(rows[1]).toHaveTextContent('Finório');
  });
});
