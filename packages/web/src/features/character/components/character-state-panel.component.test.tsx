import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import type { QueryClient } from '@tanstack/react-query';

import { aSpriteManifest } from '@/shared/hooks/sprite-manifest.mock';
import { SPRITE_MANIFEST_QUERY_KEY } from '@/shared/hooks/use-sprite-manifest.hook';
import { renderWithQuery } from '@/test/render.setup';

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
    // Both timestamps, both labelled. The mock sets them two days apart, so a panel rendering only
    // `capturedAt` for both would fail here rather than pass by coincidence.
    expect(screen.getByText('build since 01/01/2026-09:30')).toBeInTheDocument();
    expect(screen.getByText('last seen 03/01/2026-05:15')).toBeInTheDocument();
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
    renderWithQuery(<CharacterStatePanel character={aCharacter()} />);

    await openDetail();

    expect(screen.getByRole('heading', { name: 'Equipment' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Talents' })).toBeInTheDocument();
    // 45_000_000 ms = 12h 30m of hunting left.
    expect(screen.getByText(/12h 30m left/)).toBeInTheDocument();
  });

  it('says "none applied" for a piece with no imbuements — capacity is unknown here', async () => {
    renderWithQuery(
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
    renderWithQuery(<CharacterStatePanel character={aCharacter()} />);

    await openDetail();

    const talents = screen.getByRole('region', { name: 'Talent' });
    expect(within(talents).getByText('Crit chance')).toBeInTheDocument();

    const itemBase = screen.getByRole('region', { name: 'Item base' });
    expect(within(itemBase).getByText('Attack')).toBeInTheDocument();
  });

  it('keeps an abbreviated item key reachable by keyboard rather than truncating it silently', async () => {
    renderWithQuery(<CharacterStatePanel character={aCharacter()} />);

    await openDetail();

    const trigger = screen.getByRole('button', { name: 'crystal sword' });
    act(() => {
      trigger.focus();
    });

    expect(await screen.findAllByText('crystal sword')).not.toHaveLength(0);
  });
});

describe('CharacterStatePanel sprites', () => {
  const SPRITE_HOST = 'https://baiakidle.com/api/things';

  function withManifest(
    manifest = aSpriteManifest({ items: { 'crystal sword': 'object/7449.png?v=4' } }),
  ) {
    return (client: QueryClient) => client.setQueryData(SPRITE_MANIFEST_QUERY_KEY, manifest);
  }

  function itemSprites(): HTMLImageElement[] {
    return [...document.querySelectorAll<HTMLImageElement>('img[data-sprite="item"]')];
  }

  it('renders an item sprite beside each equipped piece, keyed on its itemGameKey', async () => {
    renderWithQuery(<CharacterStatePanel character={aCharacter()} />, withManifest());
    await openDetail();

    expect(itemSprites().map((image) => image.getAttribute('src'))).toContain(
      `${SPRITE_HOST}/object/7449.png?v=4`,
    );
  });

  it('leaves the slot, name, tier and attributes of the piece untouched', async () => {
    renderWithQuery(<CharacterStatePanel character={aCharacter()} />, withManifest());
    await openDetail();

    expect(screen.getByText('crystal sword')).toBeInTheDocument();
    expect(screen.getByText('legendary')).toBeInTheDocument();
    expect(screen.getByText('Crit Chance')).toBeInTheDocument();
  });

  it('renders no image for a piece the manifest does not carry, but keeps its slot', async () => {
    // 1,069 of the 1,688 equippable items have no sprite, so this is the common case.
    renderWithQuery(
      <CharacterStatePanel character={aCharacter()} />,
      withManifest(aSpriteManifest()),
    );
    await openDetail();

    expect(itemSprites()).toHaveLength(0);
    expect(screen.getByText('crystal sword')).toBeInTheDocument();
    expect(document.querySelector('[data-sprite="item"][data-sprite-empty="true"]')).toHaveStyle({
      width: '32px',
      height: '32px',
    });
  });
});
