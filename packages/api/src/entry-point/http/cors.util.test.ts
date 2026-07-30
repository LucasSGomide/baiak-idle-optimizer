import { allowedOrigins, GAME_ORIGIN, privateNetworkHeaders } from './cors.util';

const MOCK_WEB_ORIGIN = 'http://localhost:5173';

describe('cors', () => {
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
