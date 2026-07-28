import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CharacterStatePanel } from './character-state-panel.component';
import { aCharacter, anEquipmentPiece, aSnapshot } from '../mocks/character.mock';

describe('CharacterStatePanel', () => {
  it('renders from props alone, with no query client or router around it', () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    expect(screen.getByRole('heading', { name: 'Finorio' })).toBeInTheDocument();
    expect(screen.getByText(/Knight/)).toBeInTheDocument();
    expect(screen.getByText(/level 120/)).toBeInTheDocument();
    expect(screen.getByText('captured 2026-01-01 12:30 UTC')).toBeInTheDocument();
  });

  it('says "none applied" for a piece with no imbuements — capacity is unknown here', () => {
    render(
      <CharacterStatePanel
        character={aCharacter({
          snapshot: aSnapshot({ equipment: [anEquipmentPiece({ imbuements: [] })] }),
        })}
      />,
    );

    expect(screen.getByText('Imbuements: none applied')).toBeInTheDocument();
    expect(screen.queryByText(/no slots/i)).not.toBeInTheDocument();
  });

  it('renders an imbuement as remaining hunt time', () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    // 45_000_000 ms = 12h 30m of hunting left.
    expect(screen.getByText(/12h 30m left/)).toBeInTheDocument();
  });

  it('shows an empty state instead of snapshot sections when the character has never been captured', () => {
    render(<CharacterStatePanel character={aCharacter({ snapshot: null })} />);

    expect(screen.getByText(/No snapshot captured yet/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Equipment' })).not.toBeInTheDocument();
  });

  it('groups the stat vector by source', () => {
    render(<CharacterStatePanel character={aCharacter()} />);

    const talents = screen.getByRole('region', { name: 'Talent' });
    expect(within(talents).getByText('Crit chance')).toBeInTheDocument();

    const itemBase = screen.getByRole('region', { name: 'Item base' });
    expect(within(itemBase).getByText('Attack')).toBeInTheDocument();
  });
});
