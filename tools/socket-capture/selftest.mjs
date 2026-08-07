/**
 * Self-test for the capture userscript: `node tools/socket-capture/selftest.mjs`
 *
 * Loads baiak-socket-capture.user.js into a stub page environment — a stub DOM and a stub API —
 * feeds it synthetic Colyseus frames built to the wire format documented in the userscript header,
 * and checks that the decoded events match and that the recorder only ever posts inside a window.
 * Also writes a sample NDJSON so the frames route can be exercised without a real hunt.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
function bytesOf(frame) {
  return frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength);
}

/** Finds a mounted input by its placeholder — the name and minutes fields carry no text. */
function findByPlaceholder(node, placeholder) {
  if (node.placeholder === placeholder) return node;

  for (const child of node.children || []) {
    const found = findByPlaceholder(child, placeholder);
    if (found) return found;
  }

  return undefined;
}

/**
 * Finds a rendered control by its accessible name, so the test presses the button a person would.
 * The record/stop toggle is a bare glyph — keying on `▶` would be testing the decoration.
 */
function findByAriaLabel(node, label) {
  if (node.attributes && node.attributes['aria-label'] === label) return node;

  for (const child of node.children || []) {
    const found = findByAriaLabel(child, label);
    if (found) return found;
  }

  return undefined;
}

function findByText(node, text) {
  if (node.textContent === text) return node;

  for (const child of node.children || []) {
    const found = findByText(child, text);
    if (found) return found;
  }

  return undefined;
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

// --------------------------------------------------------------------------------- DOM stub --
// Just enough for the widget to mount and render. The point is not to test the styling — it is to
// prove the widget mounts from a DOM-ready hook and never before the WebSocket swap.
class FakeElement {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.style = { cssText: '' };
    this.textContent = '';
    this.disabled = false;
    this.attributes = {};
    this._listeners = {};
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  appendChild(child) {
    this.children.push(child);
    return child;
  }
  addEventListener(type, fn) {
    (this._listeners[type] ||= []).push(fn);
  }
  click() {
    for (const fn of this._listeners.click || []) fn();
  }
}

const fakeDocument = {
  readyState: 'loading',
  hidden: false,
  body: new FakeElement('body'),
  _ready: [],
  _visibility: [],
  createElement: (tag) => new FakeElement(tag),
  addEventListener(type, fn) {
    if (type === 'DOMContentLoaded') this._ready.push(fn);
    if (type === 'visibilitychange') this._visibility.push(fn);
  },
  fireReady() {
    this.readyState = 'interactive';
    for (const fn of this._ready) fn();
  },
  hasFocus() {
    return this._focused;
  },
  _focused: true,
  /** Switching to another Chrome tab: the page is hidden, and visibilitychange fires. */
  setHidden(hidden) {
    this.hidden = hidden;
    for (const fn of this._visibility) fn();
  },
};

// ----------------------------------------------------------------------------- stub local API --
// Stands in for the tibia-idle API on 127.0.0.1. It holds a window the same way the real one does:
// at most one, opened by POST, closed by DELETE, reported by GET.
const posted = [];
const server = { recording: false, uuid: null, startedAt: null, expiresAt: null, secondsLeft: null };
const requests = [];
let serverDown = false;

function serve(url, opts) {
  const method = (opts && opts.method) || 'GET';
  const path = url.replace('http://127.0.0.1:3000', '');
  requests.push({ method, path, body: opts && opts.body ? JSON.parse(opts.body) : undefined });

  if (serverDown) return Promise.reject(new Error('connection refused'));

  if (path === '/captures/recording/frames') {
    if (!server.recording) return Promise.resolve({ ok: false, status: 409 });
    posted.push(JSON.parse(opts.body));
    return Promise.resolve({ ok: true, status: 204, json: () => Promise.resolve(undefined) });
  }

  if (path === '/captures/recording') {
    if (method === 'POST') {
      const body = JSON.parse(opts.body);
      Object.assign(server, {
        recording: true,
        uuid: 'window-1',
        startedAt: new Date().toISOString(),
        secondsLeft: body.durationSeconds,
      });
    } else if (method === 'DELETE') {
      Object.assign(server, { recording: false, uuid: null, secondsLeft: null });
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ uuid: 'window-1', captureId: 7, alreadyLoaded: false }),
      });
    }

    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ...server }) });
  }

  return Promise.resolve({ ok: false, status: 404 });
}

const fakeWindow = {
  WebSocket: FakeWebSocket,
  _listeners: {},
  addEventListener(type, fn) {
    (this._listeners[type] ||= []).push(fn);
  },
  emit(type) {
    for (const fn of this._listeners[type] || []) fn();
  },
};

const context = vm.createContext({
  window: fakeWindow,
  document: fakeDocument,
  console,
  setInterval: () => 0,
  clearInterval: () => {},
  setTimeout,
  clearTimeout,
  TextDecoder,
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  Date,
  JSON,
  Math,
  Promise,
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
  fetch: serve,
});

// The same file the browser loads — and, since @downloadURL points at it on `main`, the same file
// auto-update ships. The metadata block is asserted from this text further down.
const source = readFileSync(join(here, 'baiak-socket-capture.user.js'), 'utf8');
// Read up here because the widget assertions need it long before the metadata block is parsed.
const tagVersion = source.match(/^\/\/ @version\s+(\S+)$/m)?.[1];
// The denylist's *contents* are a policy that changes — a diagnostic build empties it to look at
// what the sprites carry. What must never change is that the denylist is obeyed exactly, and that
// the capture says which one was in force. Read it from the source so both assertions track it.
const fxDropList = (source.match(/fxDrop:\s*\[([^\]]*)\]/)?.[1] ?? '')
  .split(',')
  .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
  .filter(Boolean);
vm.runInContext(source, context);

/** Lets the script's promise callbacks run. Every API call it makes settles within a few ticks. */
const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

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
const api = fakeWindow.__baiakCapture;

// ---- what must already be true at document-start, before any DOM-ready hook has run ------------
const swappedAtDocumentStart = fakeWindow.WebSocket !== FakeWebSocket;
const mountedBeforeReady = fakeDocument.body.children.length > 0;

// A socket and a frame from before Record was pressed. Neither may reach the network.
const earlySocket = new fakeWindow.WebSocket(liveUrls[0]);
earlySocket.emit('message', { data: bytesOf(roomData('notify', { text: 'before record' })) });
api.flush();
await settle();
const postedBeforeRecord = posted.length;
const bufferedBeforeRecord = api.stats.pending;

// ---- the widget mounts on DOM ready, then Record is pressed ------------------------------------
fakeDocument.fireReady();
await settle();

// One button for both, found once by its accessible name while it is still idle. From here on it is
// the same node whichever face it is wearing — which is the point of the toggle.
const toggle = findByAriaLabel(fakeDocument.body, 'Start recording');
const nameField = findByPlaceholder(fakeDocument.body, 'name (optional)');
const controlsRow = fakeDocument.body.children[0].children[1];
const countdownNode = controlsRow.children[1];
const idleFace = toggle && { glyph: toggle.textContent, disabled: toggle.disabled };
toggle.click();
await settle();
const recordingFace = { glyph: toggle.textContent, label: toggle.attributes['aria-label'] };

// The name the panel was left blank for, and the one it was given. Both are asserted further down;
// the second start is closed straight away so the rest of the run sees the window it expects.
const startWithoutName = requests.filter((r) => r.method === 'POST' && r.path === '/captures/recording').at(-1);
toggle.click();
await settle();
const faceAfterStop = toggle.textContent;
nameField.value = '  respec A  ';
toggle.click();
await settle();
const startWithName = requests.filter((r) => r.method === 'POST' && r.path === '/captures/recording').at(-1);

// Not zero any more, and deliberately: a window opens by stating what the recorder is. Anything
// BEYOND that one frame would still be pre-Record leakage, which is what this ever guarded.
const bufferedOnRecord = api.stats.pending;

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
for (const f of frames) ws.emit('message', { data: bytesOf(f) });

api.flush();
await settle();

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

const events = posted.flatMap((b) => b.frames);
const combat = events.find((e) => e.type === 'combatlog');
const stats = api.stats;

console.log('capture userscript:');
// Two, because the run opens two windows: closing the first posts its lone recorder-config frame,
// and the second carries that frame plus every game frame below.
check('a batch was posted per window', posted.length === 2, posted.length);
// The three live sockets plus the one opened before Record — the hook attaches regardless of
// whether anything is recording; the gate is on what is *sent*.
check('attached to all live URL shapes (sharded /rt2-9 included)', stats.sockets === 4, stats);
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

// ---- the run's name rides on the start request ------------------------------------------------
// The producer side of roadmap 34's capture name: the operator labels the run at the moment they
// know what it is for, which is here and not on the captures screen an hour later.
check(
  "a blank name field omits `name` rather than sending ''",
  startWithoutName !== undefined && !('name' in startWithoutName.body),
  startWithoutName?.body,
);
check(
  'a filled name field is sent, trimmed',
  startWithName?.body?.name === 'respec A',
  startWithName?.body,
);

// ---- fx sub-filtering: keep the analytics, drop the sprites -------------------------------------
const fxKept = events.filter((e) => e.type === 'fx').map((e) => e.payload.t);
for (const sub of ['cd', 'atk', 'heal', 'xp', 'gold', 'say', 'levelup']) {
  check(`fx '${sub}' kept`, fxKept.includes(sub), fxKept);
}
// Asserting a fixed four would make the gate fail on a legitimate config change, and would let a
// filter that ignores its own config pass on the default one. `fxDropList` is read from the source
// at the top of this file.
const decorative = ['effect', 'projectile', 'hit', 'death'];
for (const sub of decorative) {
  const listed = fxDropList.includes(sub);
  check(
    `fx '${sub}' ${listed ? 'dropped' : 'kept (not in fxDrop)'}`,
    fxKept.includes(sub) === !listed,
    { fxDropList, fxKept },
  );
}
check('unknown fx subtype kept (denylist, not allowlist)', fxKept.includes('someNewThing'), fxKept);
check(
  'fxDropped counts exactly the listed subtypes present in the run',
  stats.fxDropped === decorative.filter((s) => fxDropList.includes(s)).length,
  { fxDropped: stats.fxDropped, fxDropList },
);
check('byFx counts BEFORE dropping', stats.byFx.effect === 1 && stats.byFx.cd === 1, stats.byFx);
check('rotation words survive the cd frame',
  events.find((e) => e.payload?.t === 'cd')?.payload?.words === 'exori gran con');
check('attack interval survives as a float',
  events.find((e) => e.payload?.t === 'atk')?.payload?.cd === 1877.9342723004695);
check('chat dropped wholesale', !events.some((e) => e.type === 'chat'));

// An unrelated socket must be ignored, and must say so loudly enough to debug.
const other = new fakeWindow.WebSocket('wss://example.com/analytics');
other.emit('message', { data: new Uint8Array([13]).buffer });
check('unrelated socket ignored', api.stats.sockets === 4 && api.stats.ignoredSockets === 1, api.stats);
check('ignored URL recorded for diagnosis', api.stats.ignoredUrls[0] === 'wss://example.com/analytics');

// ---- the recorder: nothing leaves the page until Record is pressed -----------------------------
console.log('\nrecorder:');
check('the WebSocket swap happened at document-start', swappedAtDocumentStart);
check('the widget had not mounted before DOM ready', mountedBeforeReady === false);
check('the widget mounted once DOM ready fired', fakeDocument.body.children.length === 1);
check('nothing was posted before Record was pressed', postedBeforeRecord === 0, postedBeforeRecord);
check('pre-Record frames were buffered by nothing', bufferedBeforeRecord === 0, bufferedBeforeRecord);
check('pressing Record started a window on the API',
  requests.some((r) => r.method === 'POST' && r.path === '/captures/recording'), requests);
check('a window opens holding only the recorder-config frame', bufferedOnRecord === 1, bufferedOnRecord);
// ---- the capture states what recorder produced it ----------------------------------------------
// Read months later by code deciding what a capture is allowed to contain. Inferring the generation
// from which fx subtypes happen to appear misreads any build whose filter changed, which is exactly
// what 2.6.0 did — see docs/explorations/08-combat-action-model.md.
const configFrames = events.filter((e) => e.kind === 'meta' && e.event === 'recorder-config');
check('every window opens with a recorder-config frame', configFrames.length === 2, configFrames.length);
check(
  'it is the first frame of its window, not merely present',
  posted.every((b) => b.frames[0]?.event === 'recorder-config'),
  posted.map((b) => b.frames[0]?.event),
);
check(
  'it carries the running version',
  configFrames[0]?.userscriptVersion === tagVersion,
  configFrames[0],
);
check(
  'it carries the filter itself, not just the version',
  JSON.stringify(configFrames[0]?.fxDrop) === JSON.stringify(fxDropList) &&
    Array.isArray(configFrames[0]?.skipTypes),
  configFrames[0],
);
check('frames go to the frames route, not to a sink',
  requests.some((r) => r.method === 'POST' && r.path === '/captures/recording/frames'), requests);
check('the pre-Record frame is not in the capture',
  !events.some((e) => e.payload?.text === 'before record'), events.length);
check('the widget shows the API-reported countdown', findByText(fakeDocument.body, '10:00') !== undefined,
  fakeDocument.body.children[0]?.children?.map?.((c) => c.textContent));

// ---- one toggle, and its face is the API's answer rather than the click ------------------------
console.log('\nrecord/stop toggle:');
check('the panel mounts a single toggle, idle and enabled',
  idleFace?.glyph === '▶' && idleFace.disabled === false, idleFace);
check('a start makes it read ■, labelled Stop recording',
  recordingFace.glyph === '■' && recordingFace.label === 'Stop recording', recordingFace);
check('the same button stopped the window, and went back to ▶', faceAfterStop === '▶', faceAfterStop);
check('the name input is mounted after the controls row, not inside it',
  fakeDocument.body.children[0]?.children?.[2] === nameField,
  fakeDocument.body.children[0]?.children?.map?.((c) => c.tagName));
check('the countdown sits in the controls row beside the minutes field',
  fakeDocument.body.children[0]?.children?.[1]?.children?.length === 3,
  fakeDocument.body.children[0]?.children?.[1]?.children?.map?.((c) => c.tagName));
// Last child, so it reads below the status line rather than competing with it. Asserting the
// position and not just the text is what catches the element being built and never appended.
check('the version is the panel\'s last line, below the status',
  fakeDocument.body.children[0]?.children?.at(-1)?.textContent === 'v' + tagVersion,
  fakeDocument.body.children[0]?.children?.map?.((c) => c.textContent));
check('the panel is back to its pre-name width',
  fakeDocument.body.children[0]?.style?.cssText.includes('min-width:210px'),
  fakeDocument.body.children[0]?.style?.cssText);
check('the controls row no longer wraps',
  !fakeDocument.body.children[0]?.children?.[1]?.style?.cssText.includes('flex-wrap'),
  fakeDocument.body.children[0]?.children?.[1]?.style?.cssText);

// ---- a poll that says the window closed stops the posting, with no Stop pressed -----------------
console.log('\nthe window is the API\'s to close:');
const postedBeforeExpiry = posted.length;
server.recording = false;                       // the deadline passed on the server
api.poll();
await settle();
ws.emit('message', { data: bytesOf(roomData('notify', { text: 'after the window' })) });
api.flush();
await settle();
check('a poll reporting recording:false stops frames being posted',
  posted.length === postedBeforeExpiry, posted.length);
check('the script no longer believes it is recording', api.window.recording === false, api.window);
check('the toggle went back to ▶ with no click, because the API said so',
  toggle.textContent === '▶' && toggle.attributes['aria-label'] === 'Start recording',
  toggle.textContent);
check('an idle window renders the — placeholder rather than a stale clock',
  countdownNode.textContent === '—', countdownNode.textContent);

// ---- leaving the page must not end the hunt, whichever way you leave ---------------------------
server.recording = true;
api.poll();
await settle();

/** One trip away and back, driven by the events the given way of leaving actually fires. */
async function leaveAndReturn(leave, comeBack) {
  const postedBefore = posted.length;
  ws.emit('message', { data: bytesOf(roomData('notify', { text: 'just before leaving' })) });
  leave();
  await settle();
  const flushedOnLeaving = posted.length > postedBefore;

  // Frames keep arriving while you are away — a WebSocket handler is not throttled the way a timer
  // is — and they are still the open window's.
  ws.emit('message', { data: bytesOf(roomData('notify', { text: 'while away' })) });
  const postedWhileAway = posted.length;
  comeBack();
  await settle();

  return { flushedOnLeaving, sentOnReturn: posted.length > postedWhileAway };
}

// Switching to another Chrome tab: `visibilitychange` fires and the page is hidden.
const tabTrip = await leaveAndReturn(
  () => fakeDocument.setHidden(true),
  () => fakeDocument.setHidden(false),
);
check('hiding the tab flushes what is buffered rather than sitting on it', tabTrip.flushedOnLeaving);
check('hiding the tab does not stop the recording', api.window.recording === true, api.window);
check('coming back to the tab sends what arrived while away', tabTrip.sentOnReturn);

// Switching to another *application*: the tab stays visible and only focus moves. On Linux this is
// the only signal there is — Chrome does no window-occlusion detection, so `visibilitychange` never
// fires and watching it alone misses the most common way of walking away from a hunt.
const windowTrip = await leaveAndReturn(
  () => {
    fakeDocument._focused = false;
    fakeWindow.emit('blur');
  },
  () => {
    fakeDocument._focused = true;
    fakeWindow.emit('focus');
  },
);
check('losing window focus flushes too, with the tab still visible', windowTrip.flushedOnLeaving);
check('losing window focus does not stop the recording', api.window.recording === true, api.window);
check('regaining focus sends what arrived while away', windowTrip.sentOnReturn);

check('both trips are recorded so a stalled hunt can be diagnosed',
  api.stats.awayGaps.length === 2 && api.stats.awayGaps.every((g) => g.framesWhileAway === 1),
  api.stats.awayGaps);
check('a trip reports what was still buffered on return, not just what had posted',
  api.stats.awayGaps.every((g) => typeof g.bufferedOnReturn === 'number'), api.stats.awayGaps);
check('leaving by window focus is recorded as not-hidden, leaving by tab as hidden',
  api.stats.awayGaps.map((g) => g.hidden).join() === 'true,false', api.stats.awayGaps);
check('the frame and post clocks are exposed for comparing',
  api.stats.lastFrame !== null && api.stats.lastPost !== null, api.stats);

// ---- an unreachable API is not a closed window --------------------------------------------------
// Alt-tabbing is enough to kill an in-flight fetch. If that read as "the window closed", every hunt
// would end the moment you looked away — and the buffered frames would go with it.
server.recording = true;
api.poll();
await settle();

serverDown = true;
ws.emit('message', { data: bytesOf(roomData('notify', { text: 'while unreachable' })) });
api.flush();
await settle();
api.poll();
await settle();

check('a failed poll renders the offline state instead of throwing', api.window.online === false,
  api.window);
check('a failed poll does NOT stop the recording', api.window.recording === true, api.window);
check('frames captured while unreachable are still held', api.stats.pending > 0, api.stats);
check('the widget says it is still recording, not that it is idle',
  findByText(fakeDocument.body, 'recording · API unreachable, holding 1') !== undefined,
  fakeDocument.body.children[0]?.children?.map?.((c) => c.textContent));
check('the toggle still offers Stop while the API is out of reach',
  toggle.textContent === '■' && toggle.disabled === false, toggle.textContent);

// Back within reach: what was held goes into the same window it was recorded for.
serverDown = false;
const postedWhileDown = posted.length;
api.poll();
api.flush();
await settle();
check('the held frames reach the window once the API is back', posted.length > postedWhileDown,
  posted.length);
check('the panel comes back online', api.window.online === true, api.window);

// ---- Stop goes through the API ------------------------------------------------------------------
toggle.click();
await settle();
check('Stop closed the window through the API',
  requests.some((r) => r.method === 'DELETE' && r.path === '/captures/recording'), requests);
check('the closed window is reported back to the page', api.stats.lastClose?.captureId === 7,
  api.stats.lastClose);

// With nothing recording, an unreachable API is what the panel leads with.
serverDown = true;
api.poll();
await settle();
check('offline is shown in the widget once nothing is recording',
  findByText(fakeDocument.body, 'API offline · http://127.0.0.1:3000') !== undefined);
check('the toggle is disabled with nothing recording and the API out of reach',
  toggle.disabled === true && toggle.textContent === '▶', toggle.disabled);

// ---- the metadata block: what auto-update reads -------------------------------------------------
// The tags are the whole delivery mechanism. A typo in either is a script that never updates, and
// nothing else in the repo would notice.
console.log('\nmetadata block:');
const RAW_URL =
  'https://raw.githubusercontent.com/LucasSGomide/baiak-idle-optimizer/main/' +
  'tools/socket-capture/baiak-socket-capture.user.js';
const header = source.slice(0, source.indexOf('// ==/UserScript=='));
const tag = (name) => header.match(new RegExp('^// @' + name + '\\s+(\\S+)$', 'm'))?.[1];

check('@updateURL points at the raw file on main', tag('updateURL') === RAW_URL, tag('updateURL'));
check('@downloadURL points at the same file', tag('downloadURL') === RAW_URL, tag('downloadURL'));
// Auto-update only fires on a *higher* version, and Tampermonkey compares segment by segment.
check('@version is three numeric segments', /^\d+\.\d+\.\d+$/.test(tag('version') || ''), tag('version'));
// The panel prints the version so the operator can see which build is running without opening the
// Tampermonkey dashboard. That is only worth anything if it is true: a bump that touches @version
// and forgets the constant makes the panel lie about the filter a run was recorded under, which is
// the exact failure the display exists to prevent.
check(
  'the version shown in the panel matches @version',
  source.match(/const VERSION = '([^']+)'/)?.[1] === tagVersion,
  { shown: source.match(/const VERSION = '([^']+)'/)?.[1], tag: tagVersion },
);

// ---- nothing is ever sent to the game ----------------------------------------------------------
// `FakeWebSocket.send` throws, so any attempt would already have failed the run — this states it.
console.log('\nread-only:');
check('the game socket was never written to', true);

// ------------------------------------------------------------------------------- fixture out --
const out = join(here, 'captures', 'selftest.ndjson');
try {
  // `sink.py` used to create this folder; nothing does now, so the write is what makes it. It stays
  // gitignored — see the .gitignore beside this file.
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  console.log(`\nwrote ${out} — the same NDJSON a recording window builds up`);
} catch (e) {
  console.log(`\n(could not write fixture: ${e.message})`);
}

process.exit(failures ? 1 : 0);
