/** The game page. It runs the recorder userscript, which posts frames to this API on 127.0.0.1. */
export const GAME_ORIGIN = 'https://baiakidle.com';

/**
 * Who may call this API from a browser.
 *
 * `WEB_ORIGIN` covers the app. The game page is a second, fixed origin — it is not configurable
 * because it is not a deployment choice: baiakidle.com is the site the userscript matches.
 */
export function allowedOrigins(webOrigin: string): string[] {
  return [webOrigin, GAME_ORIGIN, GAME_ORIGIN.replace('https://', 'http://')];
}

/**
 * The methods a browser may preflight.
 *
 * **This has to be stated.** Nest's own CORS default covers every verb, but under Fastify
 * `enableCors` delegates to `@fastify/cors`, whose default is `GET,HEAD,POST` — so a `PATCH` or
 * `DELETE` from the app is refused at the preflight and the browser reports the opaque
 * "Failed to fetch", with nothing reaching a controller and nothing in the API's log.
 *
 * `cors.util.test.ts` checks this list against every method in `openapi.json`, so a route added
 * with a verb nobody thought about fails a test instead of failing in a browser.
 */
export const ALLOWED_METHODS = ['GET', 'HEAD', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE'];

/**
 * Everything `enableCors` is given, in one place so `main.ts` cannot pass the origins and forget
 * the methods — which is exactly how `PATCH` and `DELETE` came to be refused.
 */
export function corsOptions(webOrigin: string): { origin: string[]; methods: string[] } {
  return { origin: allowedOrigins(webOrigin), methods: ALLOWED_METHODS };
}

/**
 * The header a Private Network Access preflight needs, or nothing.
 *
 * Chrome treats `https://baiakidle.com` → `http://127.0.0.1` as a public page reaching into a
 * private network, and sends `Access-Control-Request-Private-Network: true` on the preflight. The
 * ordinary CORS headers are not enough on their own: without the matching allow header the browser
 * blocks the request and reports it as an opaque "Failed to fetch".
 *
 * Answering it is safe here for the reason it is asked at all — the API is bound to the machine
 * the operator is hunting from, and the only thing these routes accept is that operator's own
 * frames.
 */
export function privateNetworkHeaders(
  requestHeaders: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const requested = requestHeaders['access-control-request-private-network'];

  return requested === undefined ? {} : { 'access-control-allow-private-network': 'true' };
}
