import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { aFilterPreset } from '../mocks/talent-planner.mock';
import { aTargetCatalog } from '../mocks/target-context.mock';
import type { FilterPreset } from '../types/talent-planner.type';
import type { ScoreTarget } from '../utils/score-target.util';
import { ScoreControls } from './score-controls.component';

function renderControls(
  overrides: { filters?: FilterPreset[]; filterKey?: string; target?: ScoreTarget } = {},
) {
  const onFilterChange = vi.fn();
  const onTargetChange = vi.fn();

  render(
    <ScoreControls
      filters={
        overrides.filters ?? [
          aFilterPreset({
            key: 'knight_sustain',
            name: 'Sustain',
            description: 'Leech, regeneration and healing',
          }),
          aFilterPreset({ key: 'dps', name: 'Damage', description: 'Every offensive stat' }),
        ]
      }
      targets={aTargetCatalog().targets}
      filterKey={overrides.filterKey ?? 'knight_sustain'}
      target={overrides.target ?? { kind: 'none' }}
      onFilterChange={onFilterChange}
      onTargetChange={onTargetChange}
    />,
  );

  return { onFilterChange, onTargetChange };
}

describe('ScoreControls', () => {
  it('should read the filter description into the label, in parentheses', () => {
    renderControls();

    // On its own line under the select it made this column taller than the four beside it, which
    // knocked the whole control row out of alignment.
    expect(screen.getByText('Filter (Leech, regeneration and healing)')).toBeInTheDocument();
  });

  it('should follow the selection rather than describing the first filter', () => {
    renderControls({ filterKey: 'dps' });

    expect(screen.getByText('Filter (Every offensive stat)')).toBeInTheDocument();
  });

  it('should say plain "Filter" when the key matches nothing yet', () => {
    renderControls({ filterKey: 'not_loaded_yet' });

    expect(screen.getByText('Filter')).toBeInTheDocument();
  });

  it('should emit the picked filter', async () => {
    const { onFilterChange } = renderControls();

    await userEvent.click(screen.getByRole('combobox', { name: 'Filter' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Damage' }));

    expect(onFilterChange).toHaveBeenCalledWith('dps');
  });

  it('should default the target to none and emit a hunt when one is picked', async () => {
    const { onTargetChange } = renderControls();

    expect(screen.getByRole('combobox', { name: 'Target' })).toHaveTextContent('No target');

    await userEvent.click(screen.getByRole('combobox', { name: 'Target' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Troll Cave' }));

    expect(onTargetChange).toHaveBeenCalledWith({ kind: 'hunt', huntId: 1 });
  });

  it('should offer a stage boss as a monster target, not a hunt one', async () => {
    const { onTargetChange } = renderControls();

    await userEvent.click(screen.getByRole('combobox', { name: 'Target' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Elf Scout (stage boss)' }));

    expect(onTargetChange).toHaveBeenCalledWith({ kind: 'monster', monsterId: 42 });
  });

  it('should let a clipped description be finished by hovering it', async () => {
    renderControls();

    // It truncates rather than wrapping, to keep the control row aligned — so the whole label is
    // also its own tooltip. A sentence you cannot finish reading is worse than no sentence.
    await userEvent.hover(screen.getByText('Filter (Leech, regeneration and healing)'));

    // Radix renders the content into a portal, and duplicates it for screen readers — the text
    // being present at all is the assertion, not how many nodes carry it.
    expect(
      (await screen.findAllByText(/Filter .* Leech, regeneration and healing/)).length,
    ).toBeGreaterThan(0);
  });

  it('should keep the clipped label reachable by keyboard, not hover alone', async () => {
    renderControls();

    await userEvent.tab();

    expect(
      (await screen.findAllByText(/Filter .* Leech, regeneration and healing/)).length,
    ).toBeGreaterThan(0);
  });
});
