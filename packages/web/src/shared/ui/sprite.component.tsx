import type { CSSProperties } from 'react';

import { useSpriteManifest } from '@/shared/hooks/use-sprite-manifest.hook';
import { environment } from '@/config/environment.config';
import { cn } from '@/shared/lib/class-name.util';

/** Items are one sprite, always this size — there is no per-item geometry in the manifest. */
const ITEM_SPRITE_PX = 32;

/**
 * What a monster slot measures before the manifest can say. 268 of the 369 monsters are 64×64, so
 * the placeholder matches the common case and the layout does not shift when the manifest lands.
 */
const FALLBACK_MONSTER_PX = 64;

/**
 * Row 2 of the sheet. The four direction rows are north, east, south, west, so row 2 is the one
 * facing the viewer — the pose the game shows a creature in when it is standing still and looking
 * at you.
 */
const SOUTH_FACING_ROW = 2;

/**
 * Frame 0. `walkStart` marks where the walk cycle begins, so everything before it is the idle pose;
 * on every monster in the manifest that is frame 0 alone.
 */
const IDLE_FRAME = 0;

interface SpriteProps {
  /** Which half of the manifest to look the name up in. */
  kind: 'item' | 'monster';
  /**
   * The game's own display name — `boss.gameKey`, `summon.gameKey`, `piece.itemGameKey`,
   * `loot.itemKey`. Not the humanised label beside it: the manifest is keyed `grand_master_oberon`,
   * never `Grand Master Oberon`.
   */
  name: string;
  /**
   * Rendered edge, in px. Defaults to the sprite's own size — 32 for an item, whatever the manifest
   * states for a monster. A call site sets this rather than reaching for a Tailwind size class: a
   * monster is a crop out of a sheet, so its display size has to scale the sheet with it, which a
   * class on the outside cannot do.
   */
  size?: number;
  className?: string;
}

/**
 * A sprite from the game's asset host, looked up by display name.
 *
 * **Purely additive.** Every call site already renders the name in text, so a name the manifest
 * does not carry renders no image rather than a placeholder glyph — 1380 of 9,760 items have a
 * sprite, which makes absence the common path for items and it has to look deliberate. The slot
 * keeps its size in that case, and while the manifest is still loading, so nothing reflows when it
 * arrives.
 *
 * It reads the manifest itself rather than taking it as a prop. Tanstack Query dedupes every mount
 * onto one request, and the alternative is threading one dictionary through four features.
 */
export function Sprite({ kind, name, size, className }: SpriteProps) {
  const { data: manifest } = useSpriteManifest();

  const entry = kind === 'item' ? manifest?.items[name] : manifest?.monsters[name];

  if (kind === 'item') {
    const path = typeof entry === 'string' ? entry : undefined;
    const edge = size ?? ITEM_SPRITE_PX;

    if (path === undefined) {
      return <EmptySlot kind="item" width={edge} height={edge} className={className} />;
    }

    return (
      <img
        data-sprite="item"
        src={`${environment.spriteBaseUrl}/${path}`}
        // Decorative: the name this sprite illustrates is rendered as text beside it at every call
        // site, so announcing it again is duplication rather than description.
        alt=""
        width={edge}
        height={edge}
        className={cn('inline-block shrink-0 [image-rendering:pixelated]', className)}
      />
    );
  }

  const sheet = typeof entry === 'string' ? undefined : entry;

  if (sheet === undefined) {
    const edge = size ?? FALLBACK_MONSTER_PX;

    return <EmptySlot kind="monster" width={edge} height={edge} className={className} />;
  }

  /**
   * A monster with a single direction (three in the manifest) has no south row to pick, so the
   * clamp keeps the offset inside the sheet instead of landing past its bottom edge.
   */
  const row = Math.min(SOUTH_FACING_ROW, sheet.directions - 1);

  const width = size ?? sheet.frameW;
  const height = size ?? sheet.frameH;

  /**
   * Geometry comes from the manifest, so it cannot be a Tailwind class — `frameW`/`frameH` vary per
   * monster and Tailwind's arbitrary values are resolved at build time, not from a runtime number.
   *
   * `backgroundSize` is what makes `size` work at all: the visible window is one frame, so shrinking
   * it has to shrink the whole sheet behind it by the same factor, or the crop lands on a different
   * frame. Stated as `frames × width` rather than a scale factor because that *is* the sheet's size
   * once a frame measures `width` — and at the natural size it comes out as the sheet's own pixels.
   */
  const style: CSSProperties = {
    width: `${width}px`,
    height: `${height}px`,
    backgroundImage: `url(${environment.spriteBaseUrl}/${sheet.file})`,
    backgroundSize: `${sheet.frames * width}px ${sheet.directions * height}px`,
    backgroundPosition: `${-(IDLE_FRAME * width)}px ${-(row * height)}px`,
  };

  return (
    <span
      data-sprite="monster"
      // Decorative, same reasoning as the item `<img>` above.
      aria-hidden="true"
      style={style}
      className={cn('inline-block shrink-0 bg-no-repeat [image-rendering:pixelated]', className)}
    />
  );
}

/** Holds the space a sprite would take, so a missing or not-yet-loaded one never reflows a row. */
function EmptySlot({
  kind,
  width,
  height,
  className,
}: {
  kind: 'item' | 'monster';
  width: number;
  height: number;
  className: string | undefined;
}) {
  return (
    <span
      data-sprite={kind}
      data-sprite-empty="true"
      aria-hidden="true"
      style={{ width: `${width}px`, height: `${height}px` }}
      className={cn('inline-block shrink-0', className)}
    />
  );
}
