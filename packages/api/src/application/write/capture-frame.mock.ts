/**
 * Fixture builders for the capture wire format. Every shape here is copied from a real file in
 * `tools/socket-capture/captures/` — if a test passes against a hand-invented frame but the loader
 * fails on a real capture, the fixture was the bug.
 */

export const MOCK_CAPTURE_START_MS = 1784940243616;

export function mockLogWaveFrame(props?: {
  at?: number;
  w?: number;
  total?: number;
  boss?: boolean;
  hunt?: string;
}): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'log',
    payload: {
      text: '{hunt} — wave {w}/{total}{boss}.',
      params: {
        hunt: props?.hunt ?? 'Glooth Bandit',
        w: props?.w ?? 1,
        total: props?.total ?? 10,
        boss: props?.boss === true ? ' (BOSS)' : '',
      },
    },
    seq: 2,
    t: props?.at ?? MOCK_CAPTURE_START_MS,
  });
}

/** A `log` frame with no `params` — "Boss derrotado!" and the loot-pouch warnings look like this. */
export function mockLogTextFrame(props?: { at?: number; text?: string }): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'log',
    payload: { text: props?.text ?? 'Boss derrotado!' },
    seq: 3,
    t: props?.at ?? MOCK_CAPTURE_START_MS,
  });
}

/**
 * The recorder's self-description, emitted as the first frame of a window from userscript 2.7.0.
 * Its fields sit on the frame's **top level**, not in `payload` — that is what the mapper has to
 * read, so the mock must not quietly normalise it into a payload.
 */
export function mockRecorderConfigFrame(props?: {
  at?: number;
  userscriptVersion?: string;
  fxDrop?: unknown;
}): string {
  return JSON.stringify({
    kind: 'meta',
    event: 'recorder-config',
    userscriptVersion: props?.userscriptVersion ?? '2.7.0',
    fxDrop: props?.fxDrop ?? ['effect', 'death'],
    skipTypes: ['chat'],
    seq: 0,
    t: props?.at ?? MOCK_CAPTURE_START_MS,
  });
}

/**
 * The `notify` frame the game emits the instant a boss dies, copied from capture 68. The stage-boss
 * form of it appends `" Boss"` to the monster's name (`Draken Warmaster Boss`); a standalone boss
 * is named outright, which is half of what tells the two apart.
 */
export function mockBossDefeatFrame(props?: { at?: number; name?: string }): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'notify',
    payload: {
      kind: 'boss',
      text: '{name} derrotado!',
      params: { name: props?.name ?? 'Rupture' },
    },
    seq: 15505,
    t: props?.at ?? MOCK_CAPTURE_START_MS,
  });
}

export function mockJoinedFrame(props?: { at?: number; huntId?: string }): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'joined',
    payload: { huntId: props?.huntId ?? 'glooth-cave', wave: 1, group: 1 },
    seq: 5,
    t: props?.at ?? MOCK_CAPTURE_START_MS,
  });
}

/**
 * A `combatlog` frame. The payload is an **array** — one frame batches every line the game emitted
 * in that tick — and each entry discriminates on `k`, never `kind`.
 */
export function mockCombatlogFrame(entries: Record<string, unknown>[], at?: number): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'combatlog',
    payload: entries,
    seq: 112,
    t: at ?? MOCK_CAPTURE_START_MS,
  });
}

/** The five entry shapes, copied verbatim from the reference captures. */
export const MOCK_COMBATLOG_ENTRIES = {
  dealt: {
    k: 'dealt',
    voc: 'paladin',
    foe: { kind: 'mob', name: 'Glooth Brigand' },
    amount: 247,
    el: 'holy',
    crit: false,
    fatal: false,
    killed: false,
  },
  taken: {
    k: 'taken',
    voc: 'paladin',
    foe: { kind: 'mob', name: 'Glooth Bandit' },
    el: 'physical',
    mana: 0,
    hp: 349,
    crit: false,
  },
  healOther: { k: 'healOther', voc: 'druid', target: 'Finório', amount: 498 },
  healSelf: { k: 'healSelf', voc: 'paladin', amount: 349 },
  potion: { k: 'potion', voc: 'druid', amount: 400, mana: true },
} satisfies Record<string, Record<string, unknown>>;

export function mockFxFrame(payload: Record<string, unknown>, at?: number): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'fx',
    payload,
    seq: 9,
    t: at ?? MOCK_CAPTURE_START_MS,
  });
}

/** `fx` subtypes v1.3.0's denylist drops — their presence dates a capture to v1.2.0. */
export function mockV1_2_0FxFrames(at?: number): string[] {
  return [
    mockFxFrame({ t: 'effect', x: 6, y: 1, effectId: 319 }, at),
    mockFxFrame({ t: 'projectile', fromX: 3, fromY: 5, toX: 7, toY: 3, missileId: 38 }, at),
    mockFxFrame({ t: 'hit', targetId: 1, x: 7, y: 3, amount: 247, crit: false }, at),
    mockFxFrame({ t: 'death', x: 4, y: 3 }, at),
  ];
}

/** The `log` frame the game emits on the same millisecond as `fx.levelup`. */
export function mockLevelupLogFrame(props?: {
  at?: number;
  name?: string;
  level?: number;
}): string {
  return JSON.stringify({
    kind: 'msg',
    socket: 1,
    type: 'log',
    payload: {
      text: '{name} subiu para level {level}.',
      params: { name: props?.name ?? 'Finório', level: props?.level ?? 180 },
    },
    seq: 8439,
    t: props?.at ?? MOCK_CAPTURE_START_MS,
  });
}

/** The `fx` payload shapes the loader turns into rows, copied from the reference captures. */
export const MOCK_FX_PAYLOADS = {
  cast: { t: 'cd', slot: 0, words: 'exori dir san', cd: 4000, group: 'attack', gcd: 2000 },
  attack: { t: 'atk', memberId: 0, cd: 1606.425702811245 },
  xp: { t: 'xp', x: 3, y: 2, amount: 2280 },
  gold: { t: 'gold', x: 4, y: 3, amount: 127 },
  levelup: { t: 'levelup', memberId: 1 },
  heal: { t: 'heal', targetId: 0, amount: 498, x: 2, y: 4, kind: 'hp' },
  // Both copied from capture 70cc338d, the first file recorded under userscript 2.7.0. `missileId`
  // 38 is `exori dir san`; the `hit` is the same strike landing on the tile the projectile flew to.
  projectile: { t: 'projectile', fromX: 13, fromY: 4, toX: 7, toY: 3, missileId: 38 },
  hit: { t: 'hit', targetId: 336, x: 7, y: 3, amount: 1067, crit: false, element: 'holy' },
} satisfies Record<string, Record<string, unknown>>;

/** `fx` subtypes both userscript versions emit. */
export function mockSharedFxFrames(at?: number): string[] {
  return [
    mockFxFrame(
      { t: 'cd', slot: 0, words: 'exori dir san', cd: 4000, group: 'attack', gcd: 2000 },
      at,
    ),
    mockFxFrame({ t: 'atk', memberId: 0, cd: 1606.425702811245 }, at),
    mockFxFrame({ t: 'xp', x: 3, y: 2, amount: 2280 }, at),
  ];
}
