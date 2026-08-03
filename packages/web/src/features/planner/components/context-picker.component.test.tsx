import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { aTargetCatalog } from '../mocks/target-context.mock';
import type { ContextSelection } from '../types/target-context.type';
import { ContextPicker } from './context-picker.component';

/**
 * Radix renders its list in a portal and only while open, so an option cannot be asserted on until
 * the trigger is clicked. That is the cost of dropping the native `<select>`, and it buys a list
 * that is actually readable under the dark theme — see `shared/ui/select.tsx`.
 */
async function openPicker(name: string) {
  await userEvent.click(screen.getByRole('combobox', { name }));
}

const SELECTION: ContextSelection = {
  target: { kind: 'hunt', huntId: 1 },
  variant: 'monster',
  objective: 'dps',
};

function makeSut(selection: ContextSelection = SELECTION) {
  const catalog = aTargetCatalog();
  const onChange = vi.fn();

  render(
    <ContextPicker
      targets={catalog.targets}
      variants={catalog.variants}
      objectives={catalog.objectives}
      selection={selection}
      onChange={onChange}
    />,
  );

  return { catalog, onChange };
}

describe('ContextPicker', () => {
  it('renders the targets it is given', async () => {
    makeSut();
    await openPicker('Target');

    expect(screen.getByRole('option', { name: 'Troll Cave (lvl 1+)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Elf (lvl 8+)' })).toBeInTheDocument();
  });

  it('renders the objectives it is given', async () => {
    makeSut();
    await openPicker('Optimise for');

    expect(screen.getByRole('option', { name: 'Gold per hour' })).toBeInTheDocument();
  });

  it('offers a hunt’s stage boss as its own target, and none for a hunt without one', async () => {
    makeSut();
    await openPicker('Target');

    expect(
      screen.getByRole('option', { name: 'Elf — Elf Scout (stage boss)' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: /Troll Cave — .* \(stage boss\)/ }),
    ).not.toBeInTheDocument();
  });

  it('emits the new target when one is picked', async () => {
    const { onChange } = makeSut();

    await openPicker('Target');
    await userEvent.click(screen.getByRole('option', { name: 'Elf — Elf Scout (stage boss)' }));

    // Picking the headliner picks its variant too — scaling it as trash would be wrong.
    expect(onChange).toHaveBeenCalledWith({
      target: { kind: 'monster', monsterId: 42 },
      variant: 'stage_boss',
      objective: 'dps',
    });
  });

  it('emits the new objective when one is picked, leaving the target alone', async () => {
    const { onChange } = makeSut();

    await openPicker('Optimise for');
    await userEvent.click(screen.getByRole('option', { name: 'XP per hour' }));

    expect(onChange).toHaveBeenCalledWith({ ...SELECTION, objective: 'xp_per_hour' });
  });

  it('emits the new variant when one is picked against a single creature', async () => {
    const monsterSelection: ContextSelection = {
      target: { kind: 'monster', monsterId: 42 },
      variant: 'stage_boss',
      objective: 'dps',
    };
    const { onChange } = makeSut(monsterSelection);

    await openPicker('Variant');
    await userEvent.click(screen.getByRole('option', { name: 'Boss' }));

    expect(onChange).toHaveBeenCalledWith({ ...monsterSelection, variant: 'boss' });
  });

  it('disables the variant against a hunt, and says why rather than doing nothing', () => {
    makeSut();

    expect(screen.getByRole('combobox', { name: 'Variant' })).toBeDisabled();
    expect(screen.getByText(/A hunt is scaled as trash by definition/)).toBeInTheDocument();
  });

  it('enables the variant once a single creature is the target', () => {
    makeSut({
      target: { kind: 'monster', monsterId: 42 },
      variant: 'stage_boss',
      objective: 'dps',
    });

    expect(screen.getByRole('combobox', { name: 'Variant' })).toBeEnabled();
  });

  it('says the objective is carried but unread, rather than looking broken', () => {
    makeSut();

    expect(screen.getByText(/no planner reads it yet/)).toBeInTheDocument();
  });

  it('shows the current selection rather than resetting to the first option', () => {
    makeSut({ target: { kind: 'monster', monsterId: 42 }, variant: 'boss', objective: 'ehp' });

    // The trigger shows the selected label, which is the readable half of what Radix bought us.
    expect(screen.getByRole('combobox', { name: 'Target' })).toHaveTextContent('Elf Scout');
    expect(screen.getByRole('combobox', { name: 'Variant' })).toHaveTextContent('Boss');
    expect(screen.getByRole('combobox', { name: 'Optimise for' })).toHaveTextContent(
      'Effective HP',
    );
  });

  it('renders only the values it was given — it computes no context of its own', async () => {
    const { catalog } = makeSut();

    expect(screen.getAllByRole('combobox')).toHaveLength(3);

    // The picker's whole output is options over the catalog; a rendered `minLevel` is the API's.
    await openPicker('Target');
    expect(screen.getByRole('option', { name: /Troll Cave \(lvl 1\+\)/ })).toBeInTheDocument();
    // Its whole output is three selects — no figure of its own, derived or otherwise.
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(/effective hp:/i)).not.toBeInTheDocument();
    expect(catalog.targets).toHaveLength(2);
  });
});
