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
      mode: 'tags-split',
      prettier: true,
      override: {
        mutator: {
          path: './src/api/client.ts',
          name: 'apiFetch',
        },
      },
    },
  },
});
