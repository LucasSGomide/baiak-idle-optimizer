import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  ALLOWED_METHODS,
  allowedOrigins,
  corsOptions,
  GAME_ORIGIN,
  privateNetworkHeaders,
} from './cors.util';

const MOCK_WEB_ORIGIN = 'http://localhost:5173';

/** Every verb the committed spec exposes, which is every verb a browser will preflight. */
function methodsInOpenApi(): string[] {
  const spec = JSON.parse(
    readFileSync(join(__dirname, '../../../openapi.json'), 'utf8'),
  ) as unknown as { paths: Record<string, Record<string, unknown>> };

  return [...new Set(Object.values(spec.paths).flatMap((path) => Object.keys(path)))].map(
    (method) => method.toUpperCase(),
  );
}

describe('cors', () => {
  /**
   * The regression this exists for: `enableCors` under Fastify defaults to `GET,HEAD,POST`, so
   * adding the capture rename (`PATCH`) and delete (`DELETE`) routes made both fail at the
   * preflight with an opaque "Failed to fetch" — no controller reached, nothing logged. Checking
   * the list against the spec means the next route with an unusual verb fails here instead.
   */
  describe('ALLOWED_METHODS', () => {
    it('should cover every method the committed OpenAPI spec exposes', () => {
      const exposed = methodsInOpenApi();

      expect(exposed.length).toBeGreaterThan(0);
      expect(exposed.filter((method) => !ALLOWED_METHODS.includes(method))).toEqual([]);
    });

    it('should allow the preflighted verbs the browser refuses by default', () => {
      expect(ALLOWED_METHODS).toEqual(expect.arrayContaining(['PATCH', 'DELETE', 'PUT']));
    });
  });

  describe('corsOptions', () => {
    /** `main.ts` passes this object whole, so the methods cannot be dropped by forgetting them. */
    it('should carry the methods alongside the origins', () => {
      const sut = corsOptions(MOCK_WEB_ORIGIN);

      expect(sut.origin).toEqual(allowedOrigins(MOCK_WEB_ORIGIN));
      expect(sut.methods).toEqual(ALLOWED_METHODS);
    });
  });

  describe('allowedOrigins', () => {
    it('should allow the app and the game page, so the recorder can reach the API', () => {
      const sut = allowedOrigins(MOCK_WEB_ORIGIN);

      expect(sut).toContain(MOCK_WEB_ORIGIN);
      expect(sut).toContain(GAME_ORIGIN);
    });

    it('should allow the game page over plain http too, matching the userscript', () => {
      // The userscript matches both http:// and https:// on baiakidle.com.
      expect(allowedOrigins(MOCK_WEB_ORIGIN)).toContain('http://baiakidle.com');
    });
  });

  describe('privateNetworkHeaders', () => {
    it('should answer a private-network preflight from the game page with the allow header', () => {
      const sut = privateNetworkHeaders({
        origin: GAME_ORIGIN,
        'access-control-request-method': 'POST',
        'access-control-request-private-network': 'true',
      });

      // Without this Chrome blocks a public page reaching 127.0.0.1, whatever the other CORS
      // headers say.
      expect(sut).toEqual({ 'access-control-allow-private-network': 'true' });
    });

    it('should add nothing to a request that did not ask for private-network access', () => {
      const sut = privateNetworkHeaders({
        origin: MOCK_WEB_ORIGIN,
        'access-control-request-method': 'GET',
      });

      expect(sut).toEqual({});
    });
  });
});
