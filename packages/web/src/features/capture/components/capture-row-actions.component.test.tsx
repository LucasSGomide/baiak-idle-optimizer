import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { CaptureRowActions } from './capture-row-actions.component';

function makeSut(overrides: Partial<Parameters<typeof CaptureRowActions>[0]> = {}) {
  const props = {
    label: 'respec A',
    isConfirming: false,
    isDeleting: false,
    error: null,
    onRename: vi.fn(),
    onAsk: vi.fn(),
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };

  render(<CaptureRowActions {...props} />);

  return props;
}

describe('CaptureRowActions', () => {
  it('shows one trigger, keeping Rename and Delete out of the row until it is opened', async () => {
    makeSut();

    expect(screen.getByRole('button', { name: 'Actions for respec A' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Actions for respec A' }));

    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Rename',
      'Delete',
    ]);
  });

  it('asks the page to rename rather than doing it itself', async () => {
    const { onRename } = makeSut();

    await userEvent.click(screen.getByRole('button', { name: /Actions for/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));

    expect(onRename).toHaveBeenCalledTimes(1);
  });

  it('names the capture in the confirmation, because two runs of a hunt look alike', () => {
    makeSut({ isConfirming: true });

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete respec A');
    expect(dialog).toHaveTextContent('cannot be undone');
  });

  it('requests nothing until the confirmation is answered', async () => {
    const { onConfirm } = makeSut({ isConfirming: true });

    expect(onConfirm).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('keeps a failed delete on screen inside the dialog', () => {
    makeSut({ isConfirming: true, error: 'DELETE /captures/7 failed' });

    expect(screen.getByRole('alert')).toHaveTextContent('DELETE /captures/7 failed');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('says a delete is in flight and refuses a second press', () => {
    makeSut({ isConfirming: true, isDeleting: true });

    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
  });
});
