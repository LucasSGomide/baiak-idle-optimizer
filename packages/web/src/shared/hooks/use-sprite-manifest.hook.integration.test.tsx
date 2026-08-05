import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithQuery } from '@/test/render.setup';

import { server } from '../../../vitest.setup';
import {
  aSpriteManifest,
  spriteManifestErrorHandler,
  spriteManifestHandler,
} from './sprite-manifest.mock';
import { useSpriteManifest } from './use-sprite-manifest.hook';

/** Renders what the hook returns, so the assertions read off the DOM rather than a renderer API. */
function ManifestProbe({ label = 'probe' }: { label?: string }) {
  const { data, isPending, isError } = useSpriteManifest();

  if (isPending) return <p>{label}: loading</p>;
  if (isError) return <p>{label}: failed</p>;

  return (
    <p>
      {label}: {Object.keys(data.items).length} items, {Object.keys(data.monsters).length} monsters,
      bow at {data.items['bow']}, troll {data.monsters['troll']?.frameW}px
    </p>
  );
}

describe('useSpriteManifest', () => {
  it('fetches the manifest from the sprite host and exposes both maps', async () => {
    server.use(spriteManifestHandler(aSpriteManifest()));

    renderWithQuery(<ManifestProbe />);

    expect(
      await screen.findByText(
        /probe: 3 items, 3 monsters, bow at object\/3350\.png\?v=4, troll 64px/,
      ),
    ).toBeInTheDocument();
  });

  it('fetches once for every component that asks in the same session', async () => {
    let requests = 0;
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/manifest.json')) requests += 1;
    });
    server.use(spriteManifestHandler());

    // One provider, three consumers — the shape a page full of sprites has.
    renderWithQuery(
      <>
        <ManifestProbe label="one" />
        <ManifestProbe label="two" />
        <ManifestProbe label="three" />
      </>,
    );

    expect(await screen.findByText(/^one: 3 items/)).toBeInTheDocument();
    expect(await screen.findByText(/^three: 3 items/)).toBeInTheDocument();
    await waitFor(() => expect(requests).toBe(1));
  });

  it('surfaces an error rather than hanging when the host refuses', async () => {
    server.use(spriteManifestErrorHandler());

    renderWithQuery(<ManifestProbe />);

    expect(await screen.findByText('probe: failed')).toBeInTheDocument();
  });
});
