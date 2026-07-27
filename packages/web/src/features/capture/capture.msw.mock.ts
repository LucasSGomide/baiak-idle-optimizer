import { HttpResponse, http } from 'msw';

import { environment } from '@/config/environment.config';
import type { Capture } from './capture.type';

/** `GET /captures` served from fixtures — the one request this feature makes. */
export function capturesHandler(captures: Capture[]) {
  return http.get(`${environment.apiUrl}/captures`, () => HttpResponse.json(captures));
}

/** The same endpoint failing, for the page's error state. */
export function capturesErrorHandler() {
  return http.get(`${environment.apiUrl}/captures`, () =>
    HttpResponse.json({ message: 'boom' }, { status: 500 }),
  );
}
