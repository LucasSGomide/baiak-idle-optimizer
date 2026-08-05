import type { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { renderWithQuery } from '@/test/render.setup';

import { aSpriteManifest } from '../hooks/sprite-manifest.mock';
import { SPRITE_MANIFEST_QUERY_KEY, type SpriteManifest } from '../hooks/use-sprite-manifest.hook';
import { Sprite } from './sprite.component';

const SPRITE_HOST = 'https://baiakidle.com/api/things';

/**
 * The manifest is handed in through the query cache rather than fetched. That keeps these unit
 * tests off the network — the fetch itself is the hook's integration test, not this one's job.
 */
function withManifest(manifest: SpriteManifest = aSpriteManifest()) {
  return (client: QueryClient) => client.setQueryData(SPRITE_MANIFEST_QUERY_KEY, manifest);
}

/**
 * Both shapes are decorative, so neither is reachable by role — the name they illustrate is the
 * accessible text, and it lives at the call site. They are found structurally instead.
 */
function itemImage(container: HTMLElement): HTMLImageElement | null {
  return container.querySelector('img');
}

function slot(container: HTMLElement): HTMLElement {
  const element = container.querySelector('span[aria-hidden="true"]');
  if (element === null) throw new Error('no sprite slot rendered');

  return element as HTMLElement;
}

describe('Sprite', () => {
  it('renders an item as an image pointing at the manifest path', () => {
    const { container } = renderWithQuery(<Sprite kind="item" name="bow" />, withManifest());

    const image = itemImage(container);

    expect(image).toHaveAttribute('src', `${SPRITE_HOST}/object/3350.png?v=4`);
    expect(image).toHaveAttribute('width', '32');
    expect(image).toHaveAttribute('height', '32');
    // Decorative on purpose: the item name is already text beside it.
    expect(image).toHaveAttribute('alt', '');
  });

  it('renders a monster as frame 0 of the south-facing row of its sheet', () => {
    const { container } = renderWithQuery(<Sprite kind="monster" name="troll" />, withManifest());

    expect(slot(container)).toHaveStyle({
      width: '64px',
      height: '64px',
      backgroundImage: `url(${SPRITE_HOST}/outfit/15.png?v=4)`,
      // Row 2 of a 64px sheet — the pose facing the viewer.
      backgroundPosition: '0px -128px',
    });
  });

  it('takes the frame size from the manifest rather than assuming 64', () => {
    const { container } = renderWithQuery(<Sprite kind="monster" name="rat" />, withManifest());

    expect(slot(container)).toHaveStyle({
      width: '32px',
      height: '32px',
      backgroundPosition: '0px -64px',
    });
  });

  it('renders a masked monster from its base sheet, ignoring the mask', () => {
    const { container } = renderWithQuery(<Sprite kind="monster" name="amazon" />, withManifest());

    expect(slot(container)).toHaveStyle({
      backgroundImage: `url(${SPRITE_HOST}/outfit/137.png?v=4)`,
    });
  });

  it('keeps the offset inside the sheet when a monster has a single direction', () => {
    const manifest = aSpriteManifest({
      monsters: {
        statue: { file: 'outfit/900.png?v=4', frameW: 64, frameH: 64, directions: 1, frames: 1 },
      },
    });

    const { container } = renderWithQuery(
      <Sprite kind="monster" name="statue" />,
      withManifest(manifest),
    );

    expect(slot(container)).toHaveStyle({ backgroundPosition: '0px 0px' });
  });

  it('renders no image for a name the manifest does not carry, but holds its slot', () => {
    const { container } = renderWithQuery(
      <Sprite kind="item" name="mushroom corkscrew stairs" />,
      withManifest(),
    );

    expect(itemImage(container)).toBeNull();
    expect(slot(container)).toHaveStyle({ width: '32px', height: '32px' });
  });

  it('holds its slot while the manifest is still loading, rather than throwing', () => {
    // No seed: `data` is undefined, which is what every sprite sees on first paint.
    const { container } = renderWithQuery(<Sprite kind="monster" name="troll" />);

    expect(itemImage(container)).toBeNull();
    expect(slot(container)).toHaveStyle({ width: '64px', height: '64px' });
  });

  it('does not confuse the two halves of the manifest', () => {
    // `troll` is a monster; asking for it as an item must miss rather than render a sheet.
    const { container } = renderWithQuery(<Sprite kind="item" name="troll" />, withManifest());

    expect(itemImage(container)).toBeNull();
  });
});
