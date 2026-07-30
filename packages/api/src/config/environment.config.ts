// class-validator decorators need the metadata polyfill; drizzle-kit boots this module outside the
// Nest bootstrap, where nothing else has loaded it.
import 'reflect-metadata';

import { resolve } from 'node:path';

import { plainToInstance } from 'class-transformer';
import { IsNotEmpty, IsString, validateSync } from 'class-validator';
import { config as loadDotenv } from 'dotenv';

export const ENV_FILE_PATH = resolve(__dirname, '../../.env');

/**
 * The only place in the package allowed to read `process.env` (gotcha #6).
 * Everything else injects `ConfigService<EnvironmentConfig, true>`.
 */
export class EnvironmentConfig {
  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  BAIAK_API_URL: string = 'https://baiakidle.com/api/trpc';

  /**
   * The browser origin allowed to call this API. The front-end is served from a different origin
   * than the API in every environment (no dev proxy — architecture-web.md, Environment), so without
   * this every request from the app is blocked by CORS while curl keeps working.
   */
  @IsString()
  @IsNotEmpty()
  WEB_ORIGIN: string = 'http://localhost:5173';

  /**
   * Where `capture:load` keeps raw NDJSON files, content-addressed by sha256. Captures are 30–40 MB
   * each and are the only re-derivable record of anything the loader dropped, so this lives outside
   * the repo by default rather than under a build directory that gets cleaned.
   */
  @IsString()
  @IsNotEmpty()
  CAPTURE_STORAGE_ROOT: string = resolve(__dirname, '../../../../.captures');

  /**
   * Where a recording window's NDJSON is built up, one posted batch at a time, under the uuid the
   * window was minted with. Distinct from `CAPTURE_STORAGE_ROOT` on purpose: nothing here is
   * addressed by content yet, and everything here is disposable — the folder is emptied on boot,
   * and each file is deleted as soon as its bytes are content-addressed. Inside the package rather
   * than beside the kept captures, so a stray temp file can never be mistaken for one.
   */
  @IsString()
  @IsNotEmpty()
  CAPTURE_TEMP_ROOT: string = resolve(__dirname, '../../temp/captures');

  /**
   * Where a capture report's markdown is written. `measurements/` is the human-readable record of
   * every run and is committed — this feature *generates* that folder rather than replacing it,
   * which is why it defaults inside the repo where `CAPTURE_STORAGE_ROOT` deliberately does not.
   */
  @IsString()
  @IsNotEmpty()
  MEASUREMENTS_ROOT: string = resolve(__dirname, '../../../../measurements');

  /**
   * Copied from the browser session (`localStorage["baiak-idle-token"]`). Empty means "not
   * configured" — only the snapshot CLI needs it, so the HTTP server boots without one. The token
   * stays server-side; it is never exposed through any endpoint (roadmap 03 blocker).
   */
  @IsString()
  BAIAK_TOKEN: string = '';
}

export function validateEnvironment(raw: Record<string, unknown>): EnvironmentConfig {
  const config = plainToInstance(EnvironmentConfig, raw, { enableImplicitConversion: true });

  const errors = validateSync(config, { skipMissingProperties: false, whitelist: false });

  if (errors.length > 0) {
    const details = errors
      .map((error) => `${error.property}: ${Object.values(error.constraints ?? {}).join(', ')}`)
      .join('; ');

    throw new Error(`Invalid environment configuration — ${details}`);
  }

  return config;
}

/**
 * For processes that boot outside the Nest container (drizzle-kit). Inside the application the
 * validated config is reached through `ConfigService<EnvironmentConfig, true>`.
 */
export function loadEnvironment(): EnvironmentConfig {
  loadDotenv({ path: ENV_FILE_PATH, quiet: true });

  return validateEnvironment(process.env);
}
