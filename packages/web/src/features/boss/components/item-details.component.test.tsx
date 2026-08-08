import type { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { aSpriteManifest } from '@/shared/hooks/sprite-manifest.mock';
import { SPRITE_MANIFEST_QUERY_KEY } from '@/shared/hooks/use-sprite-manifest.hook';
import { renderWithQuery } from '@/test/render.setup';

import { aLootCoin, aLootItem } from '../mocks/boss.mock';
import { ItemDetails } from './item-details.component';

const manifest = (client: QueryClient) =>
  client.setQueryData(
    SPRITE_MANIFEST_QUERY_KEY,
    aSpriteManifest({ items: { 'falcon shield': 'object/25382.png?v=4' } }),
  );

describe('ItemDetails', () => {
  it('shows a gear item’s stat block, attributes and imbuements', () => {
    renderWithQuery(<ItemDetails item={aLootItem()} dropPercent={0.6} />, manifest);

    expect(screen.getByText('falcon shield')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Attributes' })).toBeInTheDocument();
    expect(screen.getByText('Protect Physical')).toBeInTheDocument();
    expect(screen.getByText('Shielding')).toBeInTheDocument();
    expect(screen.getByText(/imbuement slots/)).toHaveTextContent('2 imbuement slots · protection');
    expect(screen.getByText('Defence')).toBeInTheDocument();
  });

  it('reads absorption as a signed percentage and a skill as flat levels', () => {
    const item = aLootItem({
      attrs: [
        { key: 'absorb.fire', value: 8 },
        { key: 'absorb.ice', value: -8 },
        { key: 'skills.magic', value: 3 },
      ],
    });

    renderWithQuery(<ItemDetails item={item} dropPercent={1} />, manifest);

    expect(screen.getByText('Protect Fire').nextElementSibling).toHaveTextContent('+8%');
    expect(screen.getByText('Protect Ice').nextElementSibling).toHaveTextContent('-8%');
    expect(screen.getByText('Magic Level').nextElementSibling).toHaveTextContent('+3');
  });

  it('reads `wt` as the weapon type it is, never as a weight', () => {
    const sword = aLootItem({ gameKey: 'fire sword', slot: 'weapon', wt: 'sword', atk: 35 });

    renderWithQuery(<ItemDetails item={sword} dropPercent={2} />, manifest);

    expect(screen.getByText('Type').nextElementSibling).toHaveTextContent('sword');
    expect(screen.queryByText('Weight')).not.toBeInTheDocument();
  });

  it('shows the tier, level, slot and drop percent of an equippable item', () => {
    renderWithQuery(<ItemDetails item={aLootItem()} dropPercent={0.6} />, manifest);

    expect(screen.getByText('legendary')).toBeInTheDocument();
    expect(screen.getByText('shield')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(screen.getByText('0.6%')).toBeInTheDocument();
  });

  it('leaves out every section a coin has nothing to say in', () => {
    renderWithQuery(<ItemDetails item={aLootCoin()} dropPercent={65.3} />, manifest);

    expect(screen.queryByRole('list', { name: 'Attributes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Stats' })).not.toBeInTheDocument();
    expect(screen.queryByText(/imbuement slots/)).not.toBeInTheDocument();
    expect(screen.queryByText('Slot')).not.toBeInTheDocument();
    // What it does carry: its value and how often it drops.
    expect(screen.getByText(/worth/)).toHaveTextContent('worth 1 gold');
    expect(screen.getByText('65.3%')).toBeInTheDocument();
  });

  it('reads a slot with no vocations as usable by any of them', () => {
    const anyVocation = aLootItem({ vocs: null });

    renderWithQuery(<ItemDetails item={anyVocation} dropPercent={0.6} />, manifest);

    expect(screen.getByText('Any vocation')).toBeInTheDocument();
  });

  it('says nothing about vocations on an item with no slot at all', () => {
    renderWithQuery(<ItemDetails item={aLootCoin()} dropPercent={1} />, manifest);

    expect(screen.queryByText('Any vocation')).not.toBeInTheDocument();
    expect(screen.queryByText('For')).not.toBeInTheDocument();
  });
});
