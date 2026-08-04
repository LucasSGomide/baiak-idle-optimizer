import 'reflect-metadata';

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';

import { AppModule } from '../../config/modules/app.module';
import { createOpenApiDocument } from '../http/openapi.config';

export const OPENAPI_FILE_PATH = resolve(__dirname, '../../../openapi.json');

/**
 * `openapi:emit` — writes the OpenAPI document to `packages/api/openapi.json`, the file Orval
 * generates the web client from (architecture-web.md, Codegen pipeline).
 *
 * The app is created but never listens and never queries: `pg` opens connections lazily, so this
 * runs with no database — `DATABASE_URL` is validated but never connected to. The spec and the
 * generated client are committed, and `make codegen-check` fails if re-running this leaves a diff.
 */
export async function emitOpenApi(): Promise<string> {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    logger: false,
  });

  try {
    await app.init();

    const document = createOpenApiDocument(app);
    writeFileSync(OPENAPI_FILE_PATH, `${JSON.stringify(document, null, 2)}\n`);

    return OPENAPI_FILE_PATH;
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  emitOpenApi()
    .then((path) => {
      // A `ConsoleLogger` instance, not `Logger`: `logger: false` above disables the static logger
      // the `Logger` facade delegates to, and with it every later call.
      new ConsoleLogger('EmitOpenApi').log('OpenAPI document written', { path });
    })
    .catch((error: unknown) => {
      new ConsoleLogger('EmitOpenApi').error('Failed to emit the OpenAPI document', { error });
      process.exitCode = 1;
    });
}
