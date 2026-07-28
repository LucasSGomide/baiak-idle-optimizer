import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { aSegment, anEmptySegment } from '../mocks/capture-report.mock';
import { ReportSegmentPanel } from './report-segment.component';

async function openBreakdown() {
  await userEvent.setup().click(screen.getByRole('button', { name: 'Show Boss waves breakdown' }));
}

describe('ReportSegmentPanel', () => {
  it('renders its summary without the per-character breakdown on first render', () => {
    render(<ReportSegmentPanel segment={aSegment('boss')} critRateIsDisputed={false} />);

    expect(screen.getByRole('heading', { name: 'Boss waves' })).toBeInTheDocument();
    expect(screen.getByText(/of waves/)).toBeInTheDocument();
    expect(screen.getByText(/xp \(/)).toBeInTheDocument();
    expect(screen.getByText(/gold \(/)).toBeInTheDocument();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Finório')).not.toBeInTheDocument();
  });

  it('reveals the per-character rows after its trigger is activated', async () => {
    render(<ReportSegmentPanel segment={aSegment('boss')} critRateIsDisputed={false} />);

    await openBreakdown();

    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Heal share' })).toBeInTheDocument();
    expect(within(table).getByRole('row', { name: /Finório/ })).toHaveTextContent('75.00%');
    expect(within(table).getByRole('row', { name: /Nihilus/ })).toBeInTheDocument();
  });

  it('labels every crit figure when the measured rate is disputed', async () => {
    render(<ReportSegmentPanel segment={aSegment('boss')} critRateIsDisputed />);

    await openBreakdown();

    expect(screen.getByRole('row', { name: /Finório/ })).toHaveTextContent('3.00% (disputed)');
    expect(screen.getByRole('row', { name: /Nihilus/ })).toHaveTextContent('2.00% (disputed)');
  });

  it('says nothing was recorded rather than rendering an empty table', async () => {
    render(
      <ReportSegmentPanel
        segment={aSegment('boss', { characters: [] })}
        critRateIsDisputed={false}
      />,
    );

    await openBreakdown();

    expect(screen.getByText('No combat was recorded in these waves.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('renders an unknown ratio as an em dash rather than 0%', async () => {
    render(<ReportSegmentPanel segment={anEmptySegment('boss')} critRateIsDisputed={false} />);

    await openBreakdown();

    const row = screen.getByRole('row', { name: /Finório/ });
    expect(row).not.toHaveTextContent('0.00%');
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0);
  });

  it('renders from props alone, with no query client or router around it', () => {
    render(<ReportSegmentPanel segment={aSegment('trash')} critRateIsDisputed={false} />);

    expect(screen.getByRole('region', { name: 'Trash waves' })).toBeInTheDocument();
  });
});
