import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { aCapture, aFlaggedCapture } from '../mocks/capture.mock';
import { formatUserscriptVersion } from '../utils/capture-format.util';
import { CapturePartyLevelsCell, CaptureStateCell } from './capture-cells.component';

describe('CapturePartyLevelsCell', () => {
  it('reads the party level range as a badge rather than as bare text', () => {
    render(<CapturePartyLevelsCell capture={aCapture()} />);

    expect(screen.getByText('118–120')).toHaveAttribute('data-slot', 'badge');
  });

  it('drops the party lvl prefix the header already carries', () => {
    render(<CapturePartyLevelsCell capture={aCapture()} />);

    expect(screen.queryByText(/party lvl/)).not.toBeInTheDocument();
  });

  it('collapses a level party to one number', () => {
    render(
      <CapturePartyLevelsCell capture={aCapture({ partyLevelRange: { min: 120, max: 120 } })} />,
    );

    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('renders no level badge when no member was snapshotted before the capture', () => {
    render(<CapturePartyLevelsCell capture={aCapture({ partyLevelRange: null })} />);

    expect(screen.queryByText(/\d+–\d+/)).not.toBeInTheDocument();
    expect(screen.getByText('not snapshotted')).toBeInTheDocument();
  });
});

describe('CaptureStateCell', () => {
  it('warns on a flagged capture with its reason as a badge and nothing else', () => {
    render(<CaptureStateCell capture={aFlaggedCapture()} />);

    const warning = screen.getByRole('status');
    expect(within(warning).getByText('level up')).toHaveAttribute('data-slot', 'badge');
    // *When* it changed belongs to the report screen; in the table the cell is the badge alone.
    expect(warning).not.toHaveTextContent('UTC');
  });

  it.each([
    ['imbuement_expiry', 'imbuement expiry'],
    ['build_change', 'build change'],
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

describe('formatUserscriptVersion', () => {
  it('shows which recorder generation produced the capture', () => {
    expect(formatUserscriptVersion(aCapture({ userscriptVersion: '2.7.0' }))).toBe('2.7.0');
  });

  it('reads as a dash for a capture recorded before userscript 2.7.0', () => {
    // The common case among existing rows, so it must not read as a warning.
    expect(formatUserscriptVersion(aCapture({ userscriptVersion: null }))).toBe('-');
  });
});
