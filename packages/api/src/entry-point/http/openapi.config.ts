import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { OpenAPIObject } from '@nestjs/swagger';

/**
 * The single definition of the OpenAPI document, shared by the running server (`/docs`) and by
 * `openapi:emit`, which writes it to `openapi.json` for the web package's Orval codegen. Two
 * builders would drift, and the committed spec is the contract the front-end is generated from.
 */
export const openApiDocumentConfig = new DocumentBuilder()
  .setTitle('tibia-idle API')
  .setVersion('0.0.0')
  .build();

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  return SwaggerModule.createDocument(app, openApiDocumentConfig);
}
