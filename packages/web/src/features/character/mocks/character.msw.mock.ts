import { HttpResponse, http } from 'msw';

import { environment } from '@/config/environment.config';
import type { Character } from '../types/character.type';

/** `GET /characters` served from fixtures — the one request this feature makes. */
export function charactersHandler(characters: Character[]) {
  return http.get(`${environment.apiUrl}/characters`, () => HttpResponse.json(characters));
}

/** The same endpoint failing, for the page's error state. */
export function charactersErrorHandler() {
  return http.get(`${environment.apiUrl}/characters`, () =>
    HttpResponse.json({ message: 'boom' }, { status: 500 }),
  );
}
