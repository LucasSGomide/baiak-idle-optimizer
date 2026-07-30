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
