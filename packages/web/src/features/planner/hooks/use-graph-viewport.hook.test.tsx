import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useGraphViewport } from './use-graph-viewport.hook';

const CONTENT = { width: 600, height: 900 };

/**
 * The global `ResizeObserver` stub in `vitest.setup.ts` exists and never fires, which is right for
 * Radix and useless here — the bug under test is what happens *when* the container resizes. This
 * one hands the callbacks back so a test can fire them on demand.
 */
let resizeCallbacks: Array<() => void> = [];

/** jsdom lays nothing out, so `clientWidth`/`clientHeight` have to be dictated. */
let containerSize = { width: 0, height: 0 };

function fireResize(): void {
  act(() => {
    for (const callback of resizeCallbacks) callback();
  });
}

function resizeTo(width: number, height: number): void {
  containerSize = { width, height };
  fireResize();
}

/**
 * A component rather than `renderHook`, because the hook's effect only observes anything once its
 * ref is attached to a real element — which is React's job, not a test's.
 */
function mountViewport(width: number, height: number) {
  containerSize = { width, height };

  let latest: ReturnType<typeof useGraphViewport> | undefined;

  function Harness() {
    latest = useGraphViewport(CONTENT);

    return <div ref={latest.containerRef} />;
  }

  render(<Harness />);

  return {
    get viewport() {
      if (latest === undefined) throw new Error('the harness never rendered');

      return latest.viewport;
    },
    act: (run: (hook: ReturnType<typeof useGraphViewport>) => void) =>
      act(() => {
        if (latest === undefined) throw new Error('the harness never rendered');

        run(latest);
      }),
  };
}

describe('useGraphViewport', () => {
  const originalObserver = globalThis.ResizeObserver;
  const originalWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
  const originalHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');

  beforeEach(() => {
    resizeCallbacks = [];
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        resizeCallbacks.push(callback);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;

    Object.defineProperty(Element.prototype, 'clientWidth', {
      configurable: true,
      get: () => containerSize.width,
    });
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get: () => containerSize.height,
    });
  });

  afterEach(() => {
    globalThis.ResizeObserver = originalObserver;
    if (originalWidth !== undefined) {
      Object.defineProperty(Element.prototype, 'clientWidth', originalWidth);
    }
    if (originalHeight !== undefined) {
      Object.defineProperty(Element.prototype, 'clientHeight', originalHeight);
    }
  });

  it('should fit the content into the container and centre it', () => {
    // Height-constrained: 450/900 is the binding ratio, and the spare width is split either side.
    const hook = mountViewport(1200, 450);

    expect(hook.viewport.scale).toBeCloseTo(0.5);
    expect(hook.viewport.offsetX).toBeCloseTo((1200 - 600 * 0.5) / 2);
  });

  it('should never blow the content up past life size', () => {
    const hook = mountViewport(6000, 9000);

    expect(hook.viewport.scale).toBe(1);
  });

  it('should keep an untouched viewport fitted as the container settles', () => {
    const hook = mountViewport(1200, 450);

    resizeTo(1200, 900);

    expect(hook.viewport.scale).toBeCloseTo(1);
  });

  it('should leave a viewport the user zoomed alone when the container resizes', () => {
    // The regression that made clicking a node look like a zoom out and back in: the sidebar beside
    // the tree changes height whenever a query goes pending, which resized this container twice per
    // click, and every resize refitted — throwing away the zoom the user had chosen.
    const hook = mountViewport(1200, 450);

    hook.act((viewport) => viewport.zoomIn());

    const zoomed = hook.viewport.scale;

    resizeTo(1200, 900);

    expect(hook.viewport.scale).toBe(zoomed);
  });

  it('should leave a viewport the user panned alone when the container resizes', () => {
    const hook = mountViewport(1200, 450);

    hook.act((viewport) => {
      viewport.onPointerDown({
        button: 0,
        clientX: 0,
        clientY: 0,
        pointerId: 1,
        target: document.createElement('div'),
        currentTarget: { setPointerCapture: () => undefined },
      } as unknown as React.PointerEvent<HTMLDivElement>);
      viewport.onPointerMove({
        clientX: 100,
        clientY: 40,
      } as unknown as React.PointerEvent<HTMLDivElement>);
    });

    const panned = hook.viewport.offsetX;

    resizeTo(1200, 900);

    expect(hook.viewport.offsetX).toBe(panned);
  });

  it('should take the viewport back when the user asks for a fit', () => {
    const hook = mountViewport(1200, 450);

    hook.act((viewport) => viewport.zoomIn());
    hook.act((viewport) => viewport.fit());

    expect(hook.viewport.scale).toBeCloseTo(0.5);

    // And the container is its business again afterwards — Fit is a handover, not a one-off.
    resizeTo(1200, 900);

    expect(hook.viewport.scale).toBeCloseTo(1);
  });
});
