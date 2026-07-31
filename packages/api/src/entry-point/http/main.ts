import 'reflect-metadata';

import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { SwaggerModule } from '@nestjs/swagger';

import type { EnvironmentConfig } from '../../config/environment.config';
import { AppModule } from '../../config/modules/app.module';
import { corsOptions, privateNetworkHeaders } from './cors.util';
import { GlobalExceptionFilter } from './filters/global-exception.filter';
import { createOpenApiDocument } from './openapi.config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter());

  // The front-end is a separate origin (there is no dev proxy), so it cannot read a response
  // without this — the browser reports it as an opaque "Failed to fetch". The game page is the
  // second origin: the recorder userscript posts frames from baiakidle.com to 127.0.0.1.
  const config = app.get(ConfigService<EnvironmentConfig, true>);

  // Before `enableCors`, so the header is already on the reply when the CORS plugin answers the
  // preflight itself and the handler never runs.
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (request, reply, done) => {
      for (const [key, value] of Object.entries(privateNetworkHeaders(request.headers))) {
        void reply.header(key, value);
      }

      done();
    });

  // Whole options object from `cors.util`, methods included — see `ALLOWED_METHODS`. Passing only
  // the origins leaves `@fastify/cors` on its GET/HEAD/POST default, and every PATCH and DELETE
  // dies at its preflight.
  app.enableCors(corsOptions(config.get('WEB_ORIGIN', { infer: true })));

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Same document `openapi:emit` writes to openapi.json for the web package's Orval client.
  SwaggerModule.setup('docs', app, () => createOpenApiDocument(app));

  const port = 3000;
  await app.listen(port, '0.0.0.0');

  new Logger('Bootstrap').log('API listening', { port });
}

void bootstrap();
