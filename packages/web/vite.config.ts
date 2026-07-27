import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const src = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': src },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // `src/config` validates VITE_API_URL at import time, so tests need one. Pinned here rather
    // than in a local .env so CI and every machine resolve MSW handlers to the same origin.
    env: { VITE_API_URL: 'http://localhost:3000' },
    setupFiles: ['./vitest.setup.ts'],
    // Mirrors the API's `--selectProjects`: `pnpm test` is the fast tier, `test:integration` the
    // one that boots MSW and a real Tanstack Query client.
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: ['src/**/*.integration.test.{ts,tsx}'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['src/**/*.integration.test.{ts,tsx}'],
        },
      },
    ],
  },
});
