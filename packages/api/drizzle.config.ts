import { defineConfig } from 'drizzle-kit';

import { loadEnvironment } from './src/config/environment.config';

// drizzle-kit runs outside the Nest container, so it loads the same validated config
// the application uses instead of reaching for `process.env` itself (gotcha #6).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/config/database/schemas/*.schema.ts',
  out: './src/config/database/migrations',
  dbCredentials: {
    url: loadEnvironment().DATABASE_URL,
  },
  casing: 'snake_case',
  strict: true,
  verbose: true,
});
