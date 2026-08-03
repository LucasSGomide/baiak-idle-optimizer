import { useCallback, useEffect, useRef, useState } from 'react';

const MIN_SCALE = 0.25;
const MAX_SCALE = 2.5;
const STEP = 1.2;

/** Never blows a small tree up past life size — "fit" means fit, not "fill at any cost". */
const MAX_FIT_SCALE = 1;

export type ViewportType = {
  scale: number;
  offsetX: number;
  offsetY: number;
};

/**
 * Pan and zoom for the talent graph.
 *
 * The tree is laid out at a fixed pixel size — that geometry is the game's, and rescaling the layout
 * itself would mean re-deriving positions on every resize. Instead the whole thing is drawn once and
 * a CSS transform moves it, so zooming costs nothing and the edges stay aligned with the nodes by
 * construction.
 *
 * **It fits on load rather than starting at 1:1.** A 41-node tree is wider than most viewports, and
 * the shape of the tree is the thing the graph exists to show — starting scrolled means starting
 * with it hidden.
 *
 * Zoom is anchored on the pointer, not the corner, so wheeling in moves *towards* what is under the
 * cursor. Anchoring at the origin is the version that feels broken.
 */
export function useGraphViewport(content: { width: number; height: number }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<ViewportType>({ scale: 1, offsetX: 0, offsetY: 0 });
  const panOrigin = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  /**
   * Whether the user has moved the viewport themselves since the last fit.
   *
   * **This is what stops the tree jumping on every click.** The container is a flex child of a grid
   * row whose height is set by the sidebar beside it, and that sidebar changes height whenever a
   * query goes pending — so clicking a node resized the container twice, and each resize refitted,
   * which read on screen as a zoom out followed by a zoom back in. Refitting a viewport the user
   * chose is wrong regardless of what triggered it: a window resize should keep you where you were.
   *
   * A ref, not state: re-rendering on it would change nothing that is drawn.
   */
  const isUserPlaced = useRef(false);

  /** Scales the content to the container and centres it. */
  const fit = useCallback(() => {
    const container = containerRef.current;

    if (container === null || content.width <= 0 || content.height <= 0) return;

    const { clientWidth, clientHeight } = container;

    // jsdom reports zero for both, and so does a container that has not been laid out yet. Leaving
    // the viewport alone is the honest response — a scale of 0 would blank the tree.
    if (clientWidth === 0 || clientHeight === 0) return;

    const scale = Math.min(
      clientWidth / content.width,
      clientHeight / content.height,
      MAX_FIT_SCALE,
    );

    isUserPlaced.current = false;

    setViewport({
      scale,
      offsetX: (clientWidth - content.width * scale) / 2,
      offsetY: (clientHeight - content.height * scale) / 2,
    });
  }, [content.width, content.height]);

  // Fit on mount and when the tree changes size (a different vocation) — a new tree is not the
  // viewport the user placed. The observer then keeps an *unplaced* viewport centred as the
  // container settles; once they zoom or pan, it stops touching it.
  useEffect(() => {
    fit();

    const container = containerRef.current;

    if (container === null || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (isUserPlaced.current) return;

      fit();
    });
    observer.observe(container);

    return () => observer.disconnect();
  }, [fit]);

  /** Zooms by `factor` about a point in container coordinates, keeping that point put. */
  const zoomAbout = useCallback((factor: number, pointX: number, pointY: number) => {
    isUserPlaced.current = true;

    setViewport((current) => {
      const scale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
      const applied = scale / current.scale;

      return {
        scale,
        offsetX: pointX - (pointX - current.offsetX) * applied,
        offsetY: pointY - (pointY - current.offsetY) * applied,
      };
    });
  }, []);

  /** Zooms about the centre of the container — what the +/− buttons do. */
  const zoomBy = useCallback(
    (factor: number) => {
      const container = containerRef.current;
      const centreX = (container?.clientWidth ?? 0) / 2;
      const centreY = (container?.clientHeight ?? 0) / 2;

      zoomAbout(factor, centreX, centreY);
    },
    [zoomAbout],
  );

  const zoomIn = useCallback(() => zoomBy(STEP), [zoomBy]);
  const zoomOut = useCallback(() => zoomBy(1 / STEP), [zoomBy]);

  /**
   * Wheel zoom, on a **native non-passive listener** rather than React's `onWheel`.
   *
   * React attaches its wheel handler at the root as a *passive* listener, so `preventDefault()`
   * inside `onWheel` is ignored: the graph zoomed and the page scrolled at the same time. Passive
   * cannot be opted out of through the JSX prop, so the listener is registered by hand.
   */
  useEffect(() => {
    const container = containerRef.current;

    if (container === null) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();

      const bounds = container.getBoundingClientRect();

      zoomAbout(
        event.deltaY < 0 ? STEP : 1 / STEP,
        event.clientX - bounds.left,
        event.clientY - bounds.top,
      );
    };

    container.addEventListener('wheel', onWheel, { passive: false });

    return () => container.removeEventListener('wheel', onWheel);
  }, [zoomAbout]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      // Left button only, and never from a node: a click on a node ranks it, and starting a pan
      // from one would make every rank a potential drag.
      if (event.button !== 0) return;
      if ((event.target as HTMLElement).closest('button') !== null) return;

      panOrigin.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: viewport.offsetX,
        offsetY: viewport.offsetY,
      };
      setIsPanning(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [viewport.offsetX, viewport.offsetY],
  );

  const onPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const origin = panOrigin.current;

    if (origin === null) return;

    isUserPlaced.current = true;

    setViewport((current) => ({
      ...current,
      offsetX: origin.offsetX + (event.clientX - origin.x),
      offsetY: origin.offsetY + (event.clientY - origin.y),
    }));
  }, []);

  const endPan = useCallback(() => {
    panOrigin.current = null;
    setIsPanning(false);
  }, []);

  return {
    containerRef,
    viewport,
    isPanning,
    fit,
    zoomIn,
    zoomOut,
    onPointerDown,
    onPointerMove,
    endPan,
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}
