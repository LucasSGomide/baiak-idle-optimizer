import { defineConfig } from 'orval';

/**
 * Generates the API client from the committed spec, never from a running server — see
 * architecture-web.md, Codegen pipeline. Refresh the input with `make api-openapi` first.
 */
export default defineConfig({
  api: {
    input: '../api/openapi.json',
    output: {
      target: './src/api/generated/api.ts',
      schemas: './src/api/generated/model',
      client: 'react-query',
      // MSW handlers come from the same spec as the client, so they cannot drift from it.
      // `delay: false` matters: the generated handlers default to a 1s delay, which every test
      // would pay for on every request.
      mock: { type: 'msw', useExamples: false, delay: false },
      mode: 'tags-split',
      prettier: true,
      override: {
        // Orval emits `faker.number.float({ min: undefined, max: undefined })` unless it is given
        // bounds, and `exactOptionalPropertyTypes` rejects that. Bounds are the fix; the values
        // themselves are irrelevant, since every test overrides the payload.
        mock: { numberMin: 0, numberMax: 1000, stringMin: 1, stringMax: 20 },
        mutator: {
          path: './src/api/client.ts',
          name: 'apiFetch',
        },
      },
    },
  },
});
