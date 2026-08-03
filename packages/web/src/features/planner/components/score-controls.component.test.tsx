import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { aFilterPreset } from '../mocks/talent-planner.mock';
import type { FilterPreset } from '../types/talent-planner.type';
import { ScoreControls } from './score-controls.component';

function renderControls(overrides: { filters?: FilterPreset[]; filterKey?: string } = {}) {
  const onFilterChange = vi.fn();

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
      filterKey={overrides.filterKey ?? 'knight_sustain'}
      onFilterChange={onFilterChange}
    />,
  );

  return { onFilterChange };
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

  // Roadmap 33 was amended after this screen shipped one: element weights stay flat until doc 44
  // puts a picker beside a damage prediction that makes a resistance-scaled number readable.
  it('should offer no target control at all', () => {
    renderControls();

    expect(screen.queryByRole('combobox', { name: 'Target' })).not.toBeInTheDocument();
    expect(screen.queryByText(/target/i)).not.toBeInTheDocument();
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
