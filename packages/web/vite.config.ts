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
    // `src/config` validates both at import time, so tests need them. Pinned here rather than in a
    // local .env so every machine resolves MSW handlers to the same origin. The sprite host is the
    // real one: MSW intercepts it, and a fake origin would hide a wrong URL being built.
    env: {
      VITE_API_URL: 'http://localhost:3000',
      VITE_SPRITE_BASE_URL: 'https://baiakidle.com/api/things',
      // Dates render in the viewer's timezone (`shared/lib/date.util.ts`), so the suite has to pin
      // one — otherwise a UTC machine passes every local-time assertion for the wrong reason.
      // Deliberately not UTC, and deliberately a non-whole-hour-free offset from it.
      TZ: 'America/Sao_Paulo',
    },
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
