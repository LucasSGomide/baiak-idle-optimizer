import { HttpResponse, http } from 'msw';

import {
  getCharacterControllerListMockHandler,
  getCharacterControllerSnapshotMockHandler,
} from '@/api/generated/characters/characters.msw';

import type {
  Character,
  CharacterSnapshot,
  SnapshotCharactersResult,
  SnapshotEquipment,
  SnapshotImbuement,
} from '../types/character.type';

/**
 * Builders for the `GET /characters` shapes. Typed as the generated contract, so a change to the
 * API breaks the fixtures at compile time rather than leaving tests passing against a stale shape.
 */
export function anImbuement(overrides: Partial<SnapshotImbuement> = {}): SnapshotImbuement {
  return {
    imbuementGameId: 'strike',
    tier: 'powerful',
    msRemaining: 45_000_000,
    ...overrides,
  };
}

export function anEquipmentPiece(overrides: Partial<SnapshotEquipment> = {}): SnapshotEquipment {
  return {
    slot: 'weapon',
    // Space-separated, like every key in the item catalogue — the read model returns
    // `item.game_key` verbatim, and no key in `data/items.json` contains an underscore.
    itemGameKey: 'crystal sword',
    tier: 'legendary',
    attributes: [{ attributeGameId: 5, name: 'Crit Chance', level: 3 }],
    imbuements: [anImbuement()],
    ...overrides,
  };
}

export function aSnapshot(overrides: Partial<CharacterSnapshot> = {}): CharacterSnapshot {
  return {
    capturedAt: '2026-01-01T12:30:00.000Z',
    // Deliberately later than `capturedAt`: a panel test that passes with the two equal proves
    // nothing about which field it rendered.
    lastSeenAt: '2026-01-03T08:15:00.000Z',
    level: 120,
    skills: { sword: 95, shielding: 88 },
    talents: [{ nodeGameKey: 'p_might', nodeName: 'Might', rank: 10 }],
    equipment: [anEquipmentPiece()],
    stats: [
      { statKey: 'critChance', value: 12, source: 'talent' },
      { statKey: 'attack', value: 40, source: 'item_base' },
    ],
    ...overrides,
  };
}

export function aCharacter(overrides: Partial<Character> = {}): Character {
  return {
    gameId: '42',
    name: 'Finorio',
    vocation: 'knight',
    snapshot: aSnapshot(),
    ...overrides,
  };
}

/** `GET /characters` returning exactly these rows, through the handler Orval generates. */
export function charactersHandler(characters: Character[]) {
  return getCharacterControllerListMockHandler(characters);
}

/** `GET /characters` failing, for the page's error state — the generated handler only does 200. */
export function charactersErrorHandler() {
  return http.get('*/characters', () => HttpResponse.json({ message: 'boom' }, { status: 500 }));
}

export function aSnapshotRun(
  overrides: Partial<SnapshotCharactersResult> = {},
): SnapshotCharactersResult {
  return { seen: 4, inserted: 3, deduplicated: 1, ...overrides };
}

/** `POST /characters/snapshot` returning exactly these counts, through the generated handler. */
export function snapshotHandler(result: SnapshotCharactersResult) {
  return getCharacterControllerSnapshotMockHandler(result);
}

/**
 * `POST /characters/snapshot` failing with a status the screen has to tell apart — 401 for an
 * expired `BAIAK_TOKEN`, 502 for the game API itself. The generated handler only does 200.
 */
export function snapshotErrorHandler(status: number) {
  return http.post('*/characters/snapshot', () =>
    HttpResponse.json({ message: 'boom' }, { status }),
  );
}
