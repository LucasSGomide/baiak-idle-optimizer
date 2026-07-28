import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CaptureRow } from './capture-row.component';
import { aCapture, aFlaggedCapture } from '../mocks/capture.mock';

describe('CaptureRow', () => {
  it('renders hunt, duration derived from the window, and the party level range', () => {
    render(<CaptureRow capture={aCapture()} />);

    expect(screen.getByRole('heading', { name: 'Troll Cave' })).toBeInTheDocument();
    // 12:00 → 13:58 is 1h 58m; nothing in the payload states the duration.
    expect(screen.getByText('1h 58m')).toBeInTheDocument();
    expect(screen.getByText('party lvl 118–120')).toBeInTheDocument();
    expect(screen.getByText('started 2026-01-01 12:00 UTC')).toBeInTheDocument();
  });

  it('collapses a level party to one number', () => {
    render(<CaptureRow capture={aCapture({ partyLevelRange: { min: 120, max: 120 } })} />);

    expect(screen.getByText('party lvl 120')).toBeInTheDocument();
  });

  it('renders no level label when no member was snapshotted before the capture', () => {
    render(<CaptureRow capture={aCapture({ partyLevelRange: null })} />);

    expect(screen.queryByText(/party lvl/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Troll Cave' })).toBeInTheDocument();
  });

  it('says a capture never closed instead of showing a duration', () => {
    render(<CaptureRow capture={aCapture({ endedAt: null })} />);

    expect(screen.getByText('never closed')).toBeInTheDocument();
  });

  it('names a hunt the reference data does not know', () => {
    render(<CaptureRow capture={aCapture({ huntName: null })} />);

    expect(screen.getByRole('heading', { name: 'Unknown hunt' })).toBeInTheDocument();
  });

  it('warns on a flagged capture with its reason and the instant it changed', () => {
    render(<CaptureRow capture={aFlaggedCapture()} />);

    const warning = screen.getByRole('status');
    expect(warning).toHaveTextContent('someone levelled up mid-capture');
    expect(warning).toHaveTextContent('at 2026-01-01 12:22 UTC');
  });

  it.each([
    ['imbuement_expiry', 'an imbuement expired mid-capture'],
    ['build_change', 'the party build changed mid-capture'],
  ] as const)('explains the %s reason', (reason, label) => {
    render(<CaptureRow capture={aFlaggedCapture({ reason })} />);

    expect(screen.getByRole('status')).toHaveTextContent(label);
  });

  it('renders no warning at all for a homogeneous capture', () => {
    render(<CaptureRow capture={aCapture()} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
