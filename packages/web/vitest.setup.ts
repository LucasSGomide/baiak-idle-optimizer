import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { spriteManifestHandler } from './src/shared/hooks/sprite-manifest.mock';

/**
 * The one MSW server every test shares. Handlers are colocated with their feature; an integration
 * test opts in with `server.use(...handlers)`.
 *
 * `onUnhandledRequest: 'error'` is deliberate — a request nobody stubbed is a test that would
 * silently pass against a hole in the contract.
 *
 * The sprite manifest is the one **default**, not an opt-in. `<Sprite>` is a shared primitive that
 * any page may mount, and its request says nothing about the feature under test — making twenty
 * unrelated tests stub the game's asset host would be noise. A test that cares about manifest
 * content still overrides it with `server.use(spriteManifestHandler(...))`.
 */
export const server = setupServer(spriteManifestHandler());

/**
 * jsdom installs its own `AbortController`/`AbortSignal` over Node's, but `fetch` stays Node's —
 * and Node's brand-checks the signal, so every Tanstack Query request dies with "Expected signal to
 * be an instance of AbortSignal" before MSW ever sees it. Drop the signal in this tier: nothing in
 * jsdom asserts on query cancellation, and a browser never mixes the two implementations.
 */
function dropAbortSignals(): void {
  const patchedFetch = globalThis.fetch;

  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (!init?.signal) {
      return patchedFetch(input, init);
    }

    const { signal: _jsdomSignal, ...rest } = init;
    return patchedFetch(input, rest);
  };
}

/**
 * Tanstack Router restores scroll on every navigation, and jsdom has no `scrollTo` — the result is
 * a stack trace per routed test that says nothing about the test. Stubbing it keeps the output
 * readable; nothing in this tier asserts on scroll position.
 */
function stubScrollTo(): void {
  globalThis.scrollTo = (() => undefined) as typeof globalThis.scrollTo;
}

/**
 * Radix measures its floating layers with `ResizeObserver`, which jsdom does not implement — a
 * Tooltip throws on mount without it. Nothing in this tier asserts on positioning, so the stub
 * only has to exist and never fire.
 */
function stubResizeObserver(): void {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

/**
 * Radix's `Select` drives its listbox with Pointer Events and scrolls the highlighted item into
 * view. jsdom implements neither, so opening one throws before a test can assert on it. Same
 * contract as the `ResizeObserver` stub above: exist, do nothing, never be asserted on.
 */
function stubPointerApis(): void {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => undefined;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
}

beforeAll(() => {
  stubScrollTo();
  stubResizeObserver();
  stubPointerApis();
  server.listen({ onUnhandledRequest: 'error' });
  // After `listen`, so this wraps MSW's fetch rather than being replaced by it.
  dropAbortSignals();
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
