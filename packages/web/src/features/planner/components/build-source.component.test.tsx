import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { aPlannerCharacter } from '../mocks/talent-planner.mock';
import type { PlannerCharacter } from '../types/talent-planner.type';
import { BuildSource, type BuildSourceType } from './build-source.component';

const VOCATIONS = ['knight', 'paladin', 'sorcerer', 'druid', 'monk'] as const;

function renderSource(
  overrides: {
    source?: BuildSourceType;
    characters?: PlannerCharacter[];
    characterId?: string;
  } = {},
) {
  const onSourceChange = vi.fn();
  const onVocationChange = vi.fn();
  const onCharacterChange = vi.fn();
  const onLevelChange = vi.fn();

  render(
    <BuildSource
      source={overrides.source ?? 'new'}
      vocation="paladin"
      vocations={[...VOCATIONS]}
      characters={overrides.characters ?? [aPlannerCharacter()]}
      characterId={overrides.characterId}
      level={300}
      onSourceChange={onSourceChange}
      onVocationChange={onVocationChange}
      onCharacterChange={onCharacterChange}
      onLevelChange={onLevelChange}
    />,
  );

  return { onSourceChange, onVocationChange, onCharacterChange, onLevelChange };
}

describe('BuildSource', () => {
  it('should show the vocation picker while creating a new build', () => {
    renderSource({ source: 'new' });

    expect(screen.getByRole('combobox', { name: 'Vocation' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Character' })).not.toBeInTheDocument();
  });

  it('should swap the vocation picker for a character picker on the other source', () => {
    renderSource({ source: 'snapshot' });

    expect(screen.getByRole('combobox', { name: 'Character' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Vocation' })).not.toBeInTheDocument();
  });

  it('should mark which source is active', () => {
    renderSource({ source: 'snapshot' });

    expect(screen.getByRole('button', { name: 'From snapshot' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Create new' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('should emit the source when the toggle is used', async () => {
    const { onSourceChange } = renderSource({ source: 'new' });

    await userEvent.click(screen.getByRole('button', { name: 'From snapshot' }));

    expect(onSourceChange).toHaveBeenCalledWith('snapshot');
  });

  it('should refuse the snapshot source when nothing has been synced', () => {
    renderSource({ characters: [] });

    // Offering a source with nothing behind it is worse than not offering it.
    expect(screen.getByRole('button', { name: 'From snapshot' })).toBeDisabled();
  });

  it('should list only characters that actually carry a snapshot', async () => {
    renderSource({
      source: 'snapshot',
      characters: [
        aPlannerCharacter({ gameId: 'a', name: 'Rook' }),
        aPlannerCharacter({ gameId: 'b', name: 'Unsynced', snapshot: null }),
      ],
    });

    await userEvent.click(screen.getByRole('combobox', { name: 'Character' }));

    expect(await screen.findByRole('option', { name: /Rook/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Unsynced/ })).not.toBeInTheDocument();
  });

  it('should say which character and level a snapshot carries', async () => {
    renderSource({ source: 'snapshot' });

    await userEvent.click(screen.getByRole('combobox', { name: 'Character' }));

    // The level is the snapshot's, not the planner's — a stale one is the dedupe working.
    expect(
      await screen.findByRole('option', { name: /Rook — paladin lvl 183/ }),
    ).toBeInTheDocument();
  });

  it('should emit the whole character when one is picked', async () => {
    const { onCharacterChange } = renderSource({ source: 'snapshot' });

    await userEvent.click(screen.getByRole('combobox', { name: 'Character' }));
    await userEvent.click(await screen.findByRole('option', { name: /Rook/ }));

    expect(onCharacterChange).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'char-1', vocation: 'paladin' }),
    );
  });

  it('should emit the level as a number, never below one', async () => {
    const { onLevelChange } = renderSource();

    await userEvent.clear(screen.getByLabelText('Level'));

    expect(onLevelChange).toHaveBeenLastCalledWith(1);
  });
});
