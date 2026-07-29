import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { aSnapshotRun } from '../mocks/character.mock';
import { CharacterSyncButton } from './character-sync-button.component';

const idleProps = {
  onSync: () => undefined,
  isPending: false,
  result: undefined,
  failureMessage: undefined,
};

describe('CharacterSyncButton', () => {
  it('renders its idle label and emits its callback on click, from props alone', async () => {
    const onSync = vi.fn();
    render(<CharacterSyncButton {...idleProps} onSync={onSync} />);

    const button = screen.getByRole('button', { name: 'Sync from game' });
    await userEvent.setup().click(button);

    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it('renders the counts exactly as given, without recomputing one from the others', () => {
    render(
      <CharacterSyncButton
        {...idleProps}
        result={aSnapshotRun({ seen: 4, inserted: 3, deduplicated: 1 })}
      />,
    );

    expect(screen.getByText('4 seen')).toBeInTheDocument();
    expect(screen.getByText('3 inserted')).toBeInTheDocument();
    expect(screen.getByText('1 unchanged')).toBeInTheDocument();
  });

  it('is disabled while the request is in flight and cannot fire a second one', async () => {
    const onSync = vi.fn();
    render(<CharacterSyncButton {...idleProps} onSync={onSync} isPending />);

    const button = screen.getByRole('button', { name: 'Syncing…' });
    expect(button).toBeDisabled();

    await userEvent.setup().click(button);

    // The disabled button is the only throttle in front of the game API — see the component doc.
    expect(onSync).not.toHaveBeenCalled();
  });

  it('renders the failure message it was handed rather than shaping its own', () => {
    render(<CharacterSyncButton {...idleProps} failureMessage="BAIAK_TOKEN expired" />);

    expect(screen.getByRole('alert')).toHaveTextContent('BAIAK_TOKEN expired');
    expect(screen.queryByText(/seen/)).not.toBeInTheDocument();
  });
});
