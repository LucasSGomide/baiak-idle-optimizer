import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { aCapture, aFlaggedCapture } from '../mocks/capture.mock';
import { CapturePartyLevelsCell, CaptureStateCell } from './capture-cells.component';

describe('CapturePartyLevelsCell', () => {
  it('reads the party level range as a badge rather than as bare text', () => {
    render(<CapturePartyLevelsCell capture={aCapture()} />);

    expect(screen.getByText('party lvl 118–120')).toHaveAttribute('data-slot', 'badge');
  });

  it('collapses a level party to one number', () => {
    render(
      <CapturePartyLevelsCell capture={aCapture({ partyLevelRange: { min: 120, max: 120 } })} />,
    );

    expect(screen.getByText('party lvl 120')).toBeInTheDocument();
  });

  it('renders no level badge when no member was snapshotted before the capture', () => {
    render(<CapturePartyLevelsCell capture={aCapture({ partyLevelRange: null })} />);

    expect(screen.queryByText(/party lvl/)).not.toBeInTheDocument();
    expect(screen.getByText('not snapshotted')).toBeInTheDocument();
  });
});

describe('CaptureStateCell', () => {
  it('warns on a flagged capture with its reason as a badge and the instant it changed', () => {
    render(<CaptureStateCell capture={aFlaggedCapture()} />);

    const warning = screen.getByRole('status');
    expect(within(warning).getByText('someone levelled up mid-capture')).toHaveAttribute(
      'data-slot',
      'badge',
    );
    expect(warning).toHaveTextContent('at 2026-01-01 12:22 UTC');
  });

  it.each([
    ['imbuement_expiry', 'an imbuement expired mid-capture'],
    ['build_change', 'the party build changed mid-capture'],
  ] as const)('explains the %s reason', (reason, label) => {
    render(<CaptureStateCell capture={aFlaggedCapture({ reason })} />);

    expect(screen.getByRole('status')).toHaveTextContent(label);
  });

  it('marks a homogeneous capture consistent instead of warning', () => {
    render(<CaptureStateCell capture={aCapture()} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('consistent')).toBeInTheDocument();
  });
});
