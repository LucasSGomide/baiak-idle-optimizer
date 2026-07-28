import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { aCharacter, anEquipmentPiece, aSnapshot } from '../mocks/character.mock';
import { CharacterStatePanel } from './character-state-panel.component';

/** Opens the one panel on screen — the detail is deliberately absent until it is asked for. */
async function openDetail() {
  await userEvent.setup().click(screen.getByRole('button', { name: 'Show snapshot detail' }));
}

describe('CharacterStatePanel', () => {
  it('renders its summary from props alone, with no query client or router around it', () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    expect(screen.getByRole('heading', { name: 'Finorio' })).toBeInTheDocument();
    expect(screen.getByText('Knight')).toBeInTheDocument();
    expect(screen.getByText('level 120')).toBeInTheDocument();
    expect(screen.getByText('captured 2026-01-01 12:30 UTC')).toBeInTheDocument();
  });

  it('reads vocation and level as badges rather than as bare text', () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    expect(screen.getByText('Knight')).toHaveAttribute('data-slot', 'badge');
    expect(screen.getByText('level 120')).toHaveAttribute('data-slot', 'badge');
  });

  it('keeps equipment, imbuement and talent detail closed on first render', () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    expect(screen.queryByRole('heading', { name: 'Equipment' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Talents' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Stats' })).not.toBeInTheDocument();
    expect(screen.queryByText(/left$/)).not.toBeInTheDocument();
  });

  it('reveals equipment, imbuement and talent detail after its trigger is activated', async () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    await openDetail();

    expect(screen.getByRole('heading', { name: 'Equipment' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Talents' })).toBeInTheDocument();
    // 45_000_000 ms = 12h 30m of hunting left.
    expect(screen.getByText(/12h 30m left/)).toBeInTheDocument();
  });

  it('says "none applied" for a piece with no imbuements — capacity is unknown here', async () => {
    render(
      <CharacterStatePanel
        character={aCharacter({
          snapshot: aSnapshot({ equipment: [anEquipmentPiece({ imbuements: [] })] }),
        })}
      />,
    );

    await openDetail();

    expect(screen.getByText('Imbuements: none applied')).toBeInTheDocument();
    expect(screen.queryByText(/no slots/i)).not.toBeInTheDocument();
  });

  it('shows an empty state instead of a trigger when the character has never been captured', () => {
    render(<CharacterStatePanel character={aCharacter({ snapshot: null })} />);

    expect(screen.getByText(/No snapshot captured yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show snapshot detail' })).not.toBeInTheDocument();
  });

  it('groups the stat vector by source', async () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    await openDetail();

    const talents = screen.getByRole('region', { name: 'Talent' });
    expect(within(talents).getByText('Crit chance')).toBeInTheDocument();

    const itemBase = screen.getByRole('region', { name: 'Item base' });
    expect(within(itemBase).getByText('Attack')).toBeInTheDocument();
  });

  it('keeps an abbreviated item key reachable by keyboard rather than truncating it silently', async () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    await openDetail();

    const trigger = screen.getByRole('button', { name: 'crystal_sword' });
    act(() => {
      trigger.focus();
    });

    expect(await screen.findAllByText('crystal_sword')).not.toHaveLength(0);
  });
});
