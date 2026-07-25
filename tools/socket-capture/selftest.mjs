/**
 * Self-test for the capture userscript: `node tools/socket-capture/selftest.mjs`
 *
 * Loads baiak-socket-capture.user.js into a stub page environment, feeds it synthetic Colyseus
 * frames built to the wire format documented in the userscript header, and checks that the decoded
 * events match. Also writes a sample NDJSON so report.py can be exercised without a real hunt.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));

// ------------------------------------------------------------- msgpack encode (test-side only) --
function enc(v) {
  if (v === null || v === undefined) return Uint8Array.from([0xc0]);
  if (typeof v === 'boolean') return Uint8Array.from([v ? 0xc3 : 0xc2]);
  if (typeof v === 'number') {
    if (Number.isInteger(v) && v >= 0 && v < 128) return Uint8Array.from([v]);
    if (Number.isInteger(v) && v >= 0 && v < 65536) {
      const b = new Uint8Array(3);
      b[0] = 0xcd;
      new DataView(b.buffer).setUint16(1, v);
      return b;
    }
    if (Number.isInteger(v) && v >= 0) {
      const b = new Uint8Array(5);
      b[0] = 0xce;
      new DataView(b.buffer).setUint32(1, v);
      return b;
    }
    const b = new Uint8Array(9);
    b[0] = 0xcb;
    new DataView(b.buffer).setFloat64(1, v);
    return b;
  }
  if (typeof v === 'string') {
    const s = new TextEncoder().encode(v);
    if (s.length < 32) return concat(Uint8Array.from([0xa0 | s.length]), s);
    if (s.length < 256) return concat(Uint8Array.from([0xd9, s.length]), s);
    const h = new Uint8Array(3);
    h[0] = 0xda;
    new DataView(h.buffer).setUint16(1, s.length);
    return concat(h, s);
  }
  if (Array.isArray(v)) {
    const parts = v.map(enc);
    const head = v.length < 16 ? Uint8Array.from([0x90 | v.length]) : uint16Head(0xdc, v.length);
    return concat(head, ...parts);
  }
  const keys = Object.keys(v);
  const parts = keys.flatMap((k) => [enc(k), enc(v[k])]);
  const head = keys.length < 16 ? Uint8Array.from([0x80 | keys.length]) : uint16Head(0xde, keys.length);
  return concat(head, ...parts);
}
function uint16Head(tag, n) {
  const b = new Uint8Array(3);
  b[0] = tag;
  new DataView(b.buffer).setUint16(1, n);
  return b;
}
function concat(...arrs) {
  const total = arrs.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const a of arrs) {
    out.set(a, o);
    o += a.length;
  }
  return out;
}
function roomData(type, payload) {
  return concat(Uint8Array.from([13]), enc(type), enc(payload));
}

// ------------------------------------------------------------------------------- page stubs --
class FakeWebSocket {
  constructor(url, protocols) {
    if (protocols && typeof protocols === 'object' && !Array.isArray(protocols)) {
      throw new SyntaxError('invalid protocols'); // mirrors the real constructor
    }
    this.url = url;
    this.binaryType = 'blob';
    this._listeners = {};
  }
  addEventListener(type, fn) {
    (this._listeners[type] ||= []).push(fn);
  }
  emit(type, ev) {
    for (const fn of this._listeners[type] || []) fn(ev);
  }
  send() {
    throw new Error('selftest: the capture script must never send');
  }
}

const posted = [];
const fakeWindow = {
  WebSocket: FakeWebSocket,
  addEventListener() {},
};

const context = vm.createContext({
  window: fakeWindow,
  console,
  setInterval: () => 0,
  clearInterval: () => {},
  TextDecoder,
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  Date,
  JSON,
  Reflect,
  Object,
  Array,
  Set,
  Map,
  Error,
  DataView,
  Uint8Array,
  ArrayBuffer,
  Number,
  String,
  Boolean,
  fetch: (_url, opts) => {
    posted.push(JSON.parse(opts.body));
    return Promise.resolve({ ok: true });
  },
});

vm.runInContext(readFileSync(join(here, 'baiak-socket-capture.user.js'), 'utf8'), context);

// --------------------------------------------------------------------------------- exercise --
// Real URLs, copied from a live session. Two things bit earlier versions: colyseus `buildEndpoint`
// appends /<processId>/<roomId>?sessionId=…, and the path is a *sharded* /rt2-9, /rt3-6 — not the
// static /rt the bundle builds. The game runs several rooms at once (chat, city, hunt), so the
// hook must attach to each.
const liveUrls = [
  'wss://baiakidle.com/rt2-9/QWKbr3s5o/TmYIR3JQA?sessionId=hJ6TjYgb_',
  'wss://baiakidle.com/rt3-6/FkYtijhBm/cWFANCPzp?sessionId=X2GSLG1W6',
  'wss://baiakidle.com/rt/kAgQqVJ8T/xR3mBq1Zc?sessionId=abc123&_authToken=xyz',
];
const sockets = liveUrls.map((u) => new fakeWindow.WebSocket(u));
const ws = sockets[0];
const frames = [
  roomData('combatlog', [
    { k: 'dealt', voc: 'paladin', amount: 1234, el: 'holy', foe: { kind: 'mob', name: 'Glooth Bandit' }, crit: true, fatal: false, killed: false },
    { k: 'dealt', voc: 'paladin', amount: 402, el: 'physical', foe: { kind: 'mob', name: 'Glooth Bandit' }, crit: false, fatal: true, killed: true },
    { k: 'dealt', voc: 'druid', amount: 880, el: 'earth', foe: { kind: 'mob', name: 'Glooth Bandit' }, crit: false, fatal: false, killed: false },
    { k: 'taken', voc: 'druid', el: 'physical', hp: 210, mana: 0, foe: { kind: 'mob', name: 'Glooth Bandit' } },
    { k: 'taken', voc: 'paladin', el: 'fire', hp: 0, mana: 180, foe: { kind: 'mob', name: 'Glooth Golem' } },
    { k: 'healSelf', voc: 'druid', amount: 500 },
  ]),
  roomData('notify', { text: 'loot', params: { item: 'gold coin' } }),
  // fx is multiplexed. The data-bearing subtypes must survive; the decorative ones must not.
  roomData('fx', { t: 'cd', words: 'exori gran con', group: 'attack', cd: 8000, gcd: 2000, slot: 0 }),
  roomData('fx', { t: 'atk', memberId: 0, cd: 1877.9342723004695 }),
  roomData('fx', { t: 'heal', targetId: 0, kind: 'mana', amount: 400, x: 2, y: 4 }),
  roomData('fx', { t: 'xp', amount: 2424, x: 3, y: 5 }),
  roomData('fx', { t: 'gold', amount: 393, x: 3, y: 5 }),
  roomData('fx', { t: 'say', text: 'utamo vita', color: 8026879, x: 2, y: 4 }),
  roomData('fx', { t: 'levelup', memberId: 1 }),
  roomData('fx', { t: 'effect', effectId: 319, x: 8, y: 5 }),        // dropped
  roomData('fx', { t: 'projectile', missileId: 38, fromX: 3, fromY: 5, toX: 9, toY: 7 }), // dropped
  roomData('fx', { t: 'hit', targetId: 0, amount: 125, crit: false, element: 'physical', x: 3, y: 6 }), // dropped
  roomData('fx', { t: 'death', x: 7, y: 3 }),                        // dropped
  // An fx subtype we've never seen must be KEPT — fxDrop is a denylist on purpose.
  roomData('fx', { t: 'someNewThing', amount: 7 }),
  // Global player chatter: skipTypes must drop it before it ever reaches the sink.
  roomData('chat', { id: 'abc', ch: 'geral', name: 'MPiovesan', lvl: 144, text: 'spring?', voc: 'ED' }),
  concat(Uint8Array.from([15]), new Uint8Array(64)), // state patch — must be counted, not stored
];
for (const f of frames) ws.emit('message', { data: f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) });

const api = fakeWindow.__baiakCapture;
api.flush();

// ----------------------------------------------------------------------------------- assert --
let failures = 0;
function check(label, cond, detail) {
  if (cond) {
    console.log(`  ok   ${label}`);
  } else {
    failures++;
    console.log(`  FAIL ${label}${detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`);
  }
}

const events = posted.flatMap((b) => b.events);
const combat = events.find((e) => e.type === 'combatlog');
const stats = api.stats;

console.log('capture userscript:');
check('a batch was posted', posted.length === 1, posted.length);
check('attached to all live URL shapes (sharded /rt2-9 included)', stats.sockets === 3, stats);
check('ws-open recorded', events.some((e) => e.event === 'ws-open'));
check('combatlog decoded', !!combat);
check('6 entries in the combatlog payload', combat?.payload?.length === 6, combat?.payload?.length);
check('typed amount survives', combat?.payload?.[0]?.amount === 1234, combat?.payload?.[0]);
check('nested foe survives', combat?.payload?.[0]?.foe?.name === 'Glooth Bandit');
check('crit flag survives', combat?.payload?.[0]?.crit === true);
check('fatal flag survives', combat?.payload?.[1]?.fatal === true);
check('notify decoded', events.some((e) => e.type === 'notify'));
check('state patch not stored', !events.some((e) => e.kind === 'protocol' && e.code === 15));
check('state patch counted', stats.byProtocol['15'] === 1, stats.byProtocol);
check('no decode errors', stats.decodeErrors === 0, stats.lastError);
check('binaryType untouched by us', ws.binaryType === 'blob');

// ---- fx sub-filtering: keep the analytics, drop the sprites -------------------------------------
const fxKept = events.filter((e) => e.type === 'fx').map((e) => e.payload.t);
for (const sub of ['cd', 'atk', 'heal', 'xp', 'gold', 'say', 'levelup']) {
  check(`fx '${sub}' kept`, fxKept.includes(sub), fxKept);
}
for (const sub of ['effect', 'projectile', 'hit', 'death']) {
  check(`fx '${sub}' dropped`, !fxKept.includes(sub), fxKept);
}
check('unknown fx subtype kept (denylist, not allowlist)', fxKept.includes('someNewThing'), fxKept);
check('fxDropped counted', stats.fxDropped === 4, stats.fxDropped);
check('byFx counts BEFORE dropping', stats.byFx.effect === 1 && stats.byFx.cd === 1, stats.byFx);
check('rotation words survive the cd frame',
  events.find((e) => e.payload?.t === 'cd')?.payload?.words === 'exori gran con');
check('attack interval survives as a float',
  events.find((e) => e.payload?.t === 'atk')?.payload?.cd === 1877.9342723004695);
check('chat dropped wholesale', !events.some((e) => e.type === 'chat'));

// An unrelated socket must be ignored, and must say so loudly enough to debug.
const other = new fakeWindow.WebSocket('wss://example.com/analytics');
other.emit('message', { data: new Uint8Array([13]).buffer });
check('unrelated socket ignored', api.stats.sockets === 3 && api.stats.ignoredSockets === 1, api.stats);
check('ignored URL recorded for diagnosis', api.stats.ignoredUrls[0] === 'wss://example.com/analytics');

// ------------------------------------------------------------------------------- fixture out --
const out = join(here, 'captures', 'selftest.ndjson');
try {
  writeFileSync(out, events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  console.log(`\nwrote ${out} — try: python3 tools/socket-capture/report.py ${out}`);
} catch (e) {
  console.log(`\n(could not write fixture: ${e.message})`);
}

process.exit(failures ? 1 : 0);
