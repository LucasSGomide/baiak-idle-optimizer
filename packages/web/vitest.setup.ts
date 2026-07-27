import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';

/**
 * The one MSW server every test shares. Handlers are colocated with their feature as
 * `<feature>.msw.mock.ts`; an integration test opts in with `server.use(...handlers)`.
 *
 * `onUnhandledRequest: 'error'` is deliberate — a request nobody stubbed is a test that would
 * silently pass against a hole in the contract.
 */
export const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
