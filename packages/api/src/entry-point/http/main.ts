import 'reflect-metadata';

import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { SwaggerModule } from '@nestjs/swagger';

import { AppModule } from '../../config/modules/app.module';
import { GlobalExceptionFilter } from './filters/global-exception.filter';
import { createOpenApiDocument } from './openapi.config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter());

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Same document `openapi:emit` writes to openapi.json for the web package's Orval client.
  SwaggerModule.setup('docs', app, () => createOpenApiDocument(app));

  const port = 3000;
  await app.listen(port, '0.0.0.0');

  new Logger('Bootstrap').log('API listening', { port });
}

void bootstrap();
