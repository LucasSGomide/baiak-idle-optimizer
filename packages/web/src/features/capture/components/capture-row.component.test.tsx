import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { Table, TableBody } from '@/shared/ui/table';
import { aCapture, aFlaggedCapture } from '../mocks/capture.mock';
import { CaptureRow } from './capture-row.component';

/** A `tr` is only valid inside a table, and jsdom warns loudly when it is not. */
function renderRow(row: ReactNode) {
  return render(
    <Table>
      <TableBody>{row}</TableBody>
    </Table>,
  );
}

describe('CaptureRow', () => {
  it('renders hunt, duration derived from the window, and the party level range', () => {
    renderRow(<CaptureRow capture={aCapture()} />);

    const row = screen.getByRole('row', { name: /Troll Cave capture/ });

    // Two cells: the name column falls back to the hunt when the run was never labelled, and the
    // hunt column always shows the hunt.
    expect(within(row).getAllByRole('cell', { name: 'Troll Cave' })).toHaveLength(2);
    // 12:00 → 13:58 is 1h 58m; nothing in the payload states the duration.
    expect(within(row).getByText('1h 58m')).toBeInTheDocument();
    expect(within(row).getByText('party lvl 118–120')).toBeInTheDocument();
    expect(within(row).getByText('2026-01-01 12:00 UTC')).toBeInTheDocument();
  });

  it('names the run by its label, keeping the hunt in its own column', () => {
    renderRow(<CaptureRow capture={aCapture({ name: 'respec A — full magic' })} />);

    const row = screen.getByRole('row', { name: /Troll Cave capture/ });
    const cells = within(row).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('respec A — full magic');
    expect(cells[1]).toHaveTextContent('Troll Cave');
  });

  it('renders the rename and delete controls the page passes in', () => {
    renderRow(
      <CaptureRow
        capture={aCapture()}
        nameCell={<span>rename control</span>}
        actions={<button type="button">Delete</button>}
      />,
    );

    expect(screen.getByText('rename control')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('reads the party level range as a badge rather than as bare text', () => {
    renderRow(<CaptureRow capture={aCapture()} />);

    expect(screen.getByText('party lvl 118–120')).toHaveAttribute('data-slot', 'badge');
  });

  it('collapses a level party to one number', () => {
    renderRow(<CaptureRow capture={aCapture({ partyLevelRange: { min: 120, max: 120 } })} />);

    expect(screen.getByText('party lvl 120')).toBeInTheDocument();
  });

  it('renders no level badge when no member was snapshotted before the capture', () => {
    renderRow(<CaptureRow capture={aCapture({ partyLevelRange: null })} />);

    expect(screen.queryByText(/party lvl/)).not.toBeInTheDocument();
    expect(screen.getByText('not snapshotted')).toBeInTheDocument();
  });

  it('says a capture never closed instead of showing a duration', () => {
    renderRow(<CaptureRow capture={aCapture({ endedAt: null })} />);

    expect(screen.getByText('never closed')).toBeInTheDocument();
  });

  it('names a hunt the reference data does not know', () => {
    renderRow(<CaptureRow capture={aCapture({ huntName: null })} />);

    expect(screen.getAllByRole('cell', { name: 'Unknown hunt' })).toHaveLength(2);
  });

  it('calls a boss run a boss run rather than an unknown hunt', () => {
    // Its null hunt is a fact about the capture — a standalone boss is fought outside every hunt —
    // not a gap in the reference data.
    renderRow(<CaptureRow capture={aCapture({ kind: 'boss_run', huntName: null, name: null })} />);

    expect(screen.getAllByRole('cell', { name: 'Boss run' })).toHaveLength(2);
    expect(screen.queryByText('Unknown hunt')).not.toBeInTheDocument();
  });

  it('renders the link the page passes in place of the plain hunt name', () => {
    renderRow(<CaptureRow capture={aCapture()}>{<a href="/captures/1">Troll Cave</a>}</CaptureRow>);

    expect(screen.getByRole('link', { name: 'Troll Cave' })).toBeInTheDocument();
  });

  it('warns on a flagged capture with its reason as a badge and the instant it changed', () => {
    renderRow(<CaptureRow capture={aFlaggedCapture()} />);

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
    renderRow(<CaptureRow capture={aFlaggedCapture({ reason })} />);

    expect(screen.getByRole('status')).toHaveTextContent(label);
  });

  it('marks a homogeneous capture consistent instead of warning', () => {
    renderRow(<CaptureRow capture={aCapture()} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('consistent')).toBeInTheDocument();
  });
});
