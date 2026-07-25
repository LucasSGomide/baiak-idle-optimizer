// ==UserScript==
// @name         Baiak Idle — Colyseus socket capture (read-only)
// @namespace    tibia-idle
// @version      1.3.0
// @description  Tees every frame received on wss://<host>/rt into a local sink. Observe-only: it never sends a frame, never calls room.send, never touches the tRPC API.
// @author       tibia-idle repo
// @match        https://baiakidle.com/*
// @match        http://baiakidle.com/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
// @connect      localhost
// ==/UserScript==

/*
 * WHY document-start: colyseus.js grabs `globalThis.WebSocket` when its transport module first
 * evaluates, and the Room instance is module-scoped — unreachable from the page afterwards. The
 * only way in is to already own the WebSocket constructor before the bundle runs.
 *
 * WIRE FORMAT (verified against game bundle index-Bso2MvjM.js, 2026-07-24):
 *   byte 0 = colyseus Protocol:
 *     9 HANDSHAKE · 10 JOIN_ROOM · 11 ERROR · 12 LEAVE_ROOM · 13 ROOM_DATA
 *     14 ROOM_STATE · 15 ROOM_STATE_PATCH · 16 ROOM_DATA_SCHEMA · 17 ROOM_DATA_BYTES
 *   ROOM_DATA (13): [13][msgpack str or int = message type][msgpack payload]
 *   The payload is PLAIN msgpack — colyseus calls msgpackr's standalone `unpack`, which is
 *   constructed with `useRecords:false`, so no msgpackr record extensions appear on the wire.
 *   That is why this file carries its own ~100-line decoder and needs no dependency.
 *
 * Protocols 14/15 are @colyseus/schema binary state patches. They are counted, not stored:
 * decoding them needs the room's schema and they are by far the highest-volume frames.
 *
 * `fx` IS NOT PURELY COSMETIC — it is a multiplexed channel and the name misleads. It is ~94% of
 * all stored frames, but four things live in there and nowhere else:
 *   - `cd`    spell words + cooldown + gcd + slot → the rotation, per character
 *   - `atk`   auto-attack interval per member     → measured attack speed
 *   - `heal`  mana/hp restored per member         → mana sustain (combatlog only sees casts)
 *   - `xp` / `gold` / `levelup`                   → hunt efficiency
 * `cd.slot` and `atk.memberId` are the same party-member index: verified 2026-07-25, where
 * `exura sio` (slot 1) = 576 casts exactly matched combatlog healOther, and `exura gran san`
 * (slot 0) = 18 matched healSelf.
 *
 * So we drop fx by SUBTYPE, via `fxDrop` — a denylist, deliberately. An allowlist would silently
 * discard any new data-bearing subtype the game adds; this way an unknown subtype is kept and shows
 * up in `stats.byFx`, which is where you look when a report goes quiet.
 */

(function () {
  'use strict';

  const CONFIG = {
    sink: 'http://127.0.0.1:8787/ingest',
    // Observed live: wss://baiakidle.com/rt2-9/QWKbr3s5o/TmYIR3JQA?sessionId=…
    // The path is NOT the static /rt the bundle builds — matchmaking hands back a sharded
    // `publicAddress` (/rt2-9, /rt3-6, …), and colyseus `buildEndpoint` then appends
    // /<processId>/<roomId>?sessionId=…. So: any first path segment starting with "rt".
    urlMatch: /^wss?:\/\/[^/]+\/rt[^/?]*(\/|\?|$)/i,
    flushMs: 2000,
    flushAt: 200,                  // events buffered before an early flush
    maxBuffer: 50000,              // hard cap; oldest dropped, counted in stats
    ringSize: 5000,                // kept in-page for manual drain via __baiakCapture
    // Whole message types to drop. `chat` is global player chatter (geral/help/market) — it carries
    // no combat data at all; the Server Log line the game shows you is rendered from `combatlog`.
    skipTypes: ['chat'],
    // `fx` subtypes to drop — see the fx note in the header. All four of these are decoration or
    // strictly redundant, and together they are ~80% of stored frames:
    //   effect/projectile  sprite ids and coordinates, no amounts
    //   hit                subsumed by combatlog: the dealt half matched it element-for-element,
    //                      and the taken half (targetId 0) is a SUBSET — 2587 vs 3233, because a
    //                      hit fully absorbed by Magic Shield renders no number
    //   death              exactly equals combatlog's `killed` count, and carries only x/y
    fxDrop: ['effect', 'projectile', 'hit', 'death'],
    verbose: false,                // log every decoded message type to the console
  };

  const root = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const sessionId = new Date().toISOString().replace(/[:.]/g, '-');

  // ---------------------------------------------------------------- msgpack --
  // Minimal decoder: everything msgpack defines except ext bodies (kept as base64).
  function decodeMsgpack(u8, offset) {
    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let p = offset;

    function str(len) {
      const s = new TextDecoder('utf-8').decode(u8.subarray(p, p + len));
      p += len;
      return s;
    }
    function bin(len) {
      const b = u8.slice(p, p + len);
      p += len;
      return { $bin: b64(b) };
    }
    function ext(len, type) {
      const b = u8.slice(p, p + len);
      p += len;
      return { $ext: type, data: b64(b) };
    }
    function arr(len) {
      const out = new Array(len);
      for (let i = 0; i < len; i++) out[i] = value();
      return out;
    }
    function map(len) {
      const out = {};
      for (let i = 0; i < len; i++) {
        const k = value();
        out[typeof k === 'string' ? k : String(k)] = value();
      }
      return out;
    }

    function value() {
      const b = u8[p++];
      if (b < 0x80) return b;                       // positive fixint
      if (b < 0x90) return map(b & 0x0f);           // fixmap
      if (b < 0xa0) return arr(b & 0x0f);           // fixarray
      if (b < 0xc0) return str(b & 0x1f);           // fixstr
      if (b >= 0xe0) return b - 0x100;              // negative fixint

      switch (b) {
        case 0xc0: return null;
        case 0xc2: return false;
        case 0xc3: return true;
        case 0xc4: return bin(u8[p++]);
        case 0xc5: { const n = view.getUint16(p); p += 2; return bin(n); }
        case 0xc6: { const n = view.getUint32(p); p += 4; return bin(n); }
        case 0xc7: { const n = u8[p++], t = view.getInt8(p++); return ext(n, t); }
        case 0xc8: { const n = view.getUint16(p); p += 2; const t = view.getInt8(p++); return ext(n, t); }
        case 0xc9: { const n = view.getUint32(p); p += 4; const t = view.getInt8(p++); return ext(n, t); }
        case 0xca: { const v = view.getFloat32(p); p += 4; return v; }
        case 0xcb: { const v = view.getFloat64(p); p += 8; return v; }
        case 0xcc: return u8[p++];
        case 0xcd: { const v = view.getUint16(p); p += 2; return v; }
        case 0xce: { const v = view.getUint32(p); p += 4; return v; }
        case 0xcf: { const v = view.getBigUint64(p); p += 8; return Number(v); }
        case 0xd0: { const v = view.getInt8(p); p += 1; return v; }
        case 0xd1: { const v = view.getInt16(p); p += 2; return v; }
        case 0xd2: { const v = view.getInt32(p); p += 4; return v; }
        case 0xd3: { const v = view.getBigInt64(p); p += 8; return Number(v); }
        case 0xd4: return ext(1, view.getInt8(p++));
        case 0xd5: return ext(2, view.getInt8(p++));
        case 0xd6: return ext(4, view.getInt8(p++));
        case 0xd7: return ext(8, view.getInt8(p++));
        case 0xd8: return ext(16, view.getInt8(p++));
        case 0xd9: return str(u8[p++]);
        case 0xda: { const n = view.getUint16(p); p += 2; return str(n); }
        case 0xdb: { const n = view.getUint32(p); p += 4; return str(n); }
        case 0xdc: { const n = view.getUint16(p); p += 2; return arr(n); }
        case 0xdd: { const n = view.getUint32(p); p += 4; return arr(n); }
        case 0xde: { const n = view.getUint16(p); p += 2; return map(n); }
        case 0xdf: { const n = view.getUint32(p); p += 4; return map(n); }
        default: throw new Error('msgpack: unknown byte 0x' + b.toString(16));
      }
    }

    const v = value();
    return { value: v, offset: p };
  }

  function b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    return btoa(s);
  }

  // Colyseus writes the message type with its own encoder, which is msgpack-compatible for the
  // str/int cases it emits (see `encode.string` / `encode.number` in the bundle).
  function readMessageType(u8, offset) {
    const b = u8[offset];
    const isString = (b > 0xa0 && b < 0xc0) || b === 0xd9 || b === 0xda || b === 0xdb;
    const { value, offset: next } = decodeMsgpack(u8, offset);
    return { type: isString ? value : `i${value}`, offset: next };
  }

  // ------------------------------------------------------------------ state --
  const stats = {
    session: sessionId,
    sockets: 0,
    ignoredSockets: 0,   // constructed but not matching urlMatch — if this climbs while sockets
    ignoredUrls: [],     // stays 0, the filter is wrong: read ignoredUrls and fix urlMatch
    frames: 0,
    stored: 0,
    dropped: 0,
    posted: 0,
    postFailures: 0,
    decodeErrors: 0,
    byType: {},
    byProtocol: {},
    byFx: {},            // every fx subtype seen, counted before fxDrop is applied — an unfamiliar
    fxDropped: 0,        // key here is the game adding one, and worth reading before it's dropped
    lastError: null,
  };

  let pending = [];       // awaiting POST to the sink
  const ring = [];        // in-page tail, for manual drain
  let seq = 0;

  function record(evt) {
    evt.seq = seq++;
    evt.t = Date.now();
    stats.stored++;

    pending.push(evt);
    if (pending.length > CONFIG.maxBuffer) {
      stats.dropped += pending.length - CONFIG.maxBuffer;
      pending = pending.slice(-CONFIG.maxBuffer);
    }

    ring.push(evt);
    if (ring.length > CONFIG.ringSize) ring.shift();

    if (pending.length >= CONFIG.flushAt) flush();
  }

  // ------------------------------------------------------------------- sink --
  let flushing = false;

  function post(body, onOk, onFail) {
    const json = JSON.stringify(body);
    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({
        method: 'POST',
        url: CONFIG.sink,
        headers: { 'Content-Type': 'application/json' },
        data: json,
        onload: (r) => (r.status >= 200 && r.status < 300 ? onOk() : onFail('HTTP ' + r.status)),
        onerror: () => onFail('network error'),
        ontimeout: () => onFail('timeout'),
        timeout: 15000,
      });
      return;
    }
    // Fallback when the script is installed with @grant none. Chrome treats http://127.0.0.1 as a
    // secure origin, and sink.py answers the private-network preflight, so this path works too.
    fetch(CONFIG.sink, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: json,
      mode: 'cors',
      keepalive: json.length < 60000,
    })
      .then((r) => (r.ok ? onOk() : onFail('HTTP ' + r.status)))
      .catch((e) => onFail(String(e)));
  }

  function flush() {
    if (flushing || pending.length === 0) return;
    flushing = true;
    const batch = pending;
    pending = [];
    post(
      { session: sessionId, events: batch },
      () => {
        stats.posted += batch.length;
        flushing = false;
      },
      (err) => {
        stats.postFailures++;
        stats.lastError = err;
        // Re-queue at the front so nothing is lost while the sink is down.
        pending = batch.concat(pending);
        if (pending.length > CONFIG.maxBuffer) {
          stats.dropped += pending.length - CONFIG.maxBuffer;
          pending = pending.slice(-CONFIG.maxBuffer);
        }
        flushing = false;
      }
    );
  }

  setInterval(flush, CONFIG.flushMs);
  root.addEventListener('beforeunload', flush);

  // ------------------------------------------------------------------- hook --
  const NativeWebSocket = root.WebSocket;
  const skip = new Set(CONFIG.skipTypes);
  const fxDrop = new Set(CONFIG.fxDrop);

  function attach(ws, url) {
    const socketId = ++stats.sockets;
    record({ kind: 'meta', event: 'ws-open', socket: socketId, url: String(url) });

    ws.addEventListener('message', (ev) => {
      stats.frames++;
      let u8;
      try {
        if (ev.data instanceof ArrayBuffer) u8 = new Uint8Array(ev.data);
        else if (ArrayBuffer.isView(ev.data)) u8 = new Uint8Array(ev.data.buffer, ev.data.byteOffset, ev.data.byteLength);
        else {
          record({ kind: 'text', socket: socketId, data: String(ev.data).slice(0, 4000) });
          return;
        }
      } catch (e) {
        stats.decodeErrors++;
        return;
      }

      const code = u8[0];
      stats.byProtocol[code] = (stats.byProtocol[code] || 0) + 1;

      // 14/15 are schema state patches: high volume, binary, and useless without the room schema.
      if (code === 14 || code === 15) return;

      if (code !== 13 && code !== 17) {
        record({ kind: 'protocol', socket: socketId, code, bytes: u8.length });
        return;
      }

      try {
        const { type, offset } = readMessageType(u8, 1);
        stats.byType[type] = (stats.byType[type] || 0) + 1;
        if (CONFIG.verbose) console.log('[capture]', type);
        if (skip.has(type)) return;

        if (code === 17) {
          record({ kind: 'msg', socket: socketId, type, raw: b64(u8.slice(offset)) });
          return;
        }
        const payload = u8.length > offset ? decodeMsgpack(u8, offset).value : undefined;

        // fx is multiplexed: count every subtype, then drop only the decorative/redundant ones.
        if (type === 'fx' && payload && typeof payload === 'object' && !Array.isArray(payload)) {
          const sub = String(payload.t);
          stats.byFx[sub] = (stats.byFx[sub] || 0) + 1;
          if (fxDrop.has(sub)) {
            stats.fxDropped++;
            return;
          }
        }

        record({ kind: 'msg', socket: socketId, type, payload });
      } catch (e) {
        stats.decodeErrors++;
        stats.lastError = String(e);
        record({ kind: 'decode-error', socket: socketId, error: String(e), raw: b64(u8.slice(0, 512)) });
      }
    });

    ws.addEventListener('close', (ev) =>
      record({ kind: 'meta', event: 'ws-close', socket: socketId, code: ev.code, reason: ev.reason })
    );
    ws.addEventListener('error', () => record({ kind: 'meta', event: 'ws-error', socket: socketId }));
  }

  function WrappedWebSocket(...args) {
    // Reflect.construct keeps subclassing and the colyseus try/catch fallback intact: the transport
    // first tries `new WebSocket(url, {headers, protocols})`, expects it to throw, and retries.
    const ws = Reflect.construct(NativeWebSocket, args, new.target || WrappedWebSocket);
    try {
      const url = String(args[0]);
      if (CONFIG.urlMatch.test(url)) {
        attach(ws, url);
      } else {
        stats.ignoredSockets++;
        if (stats.ignoredUrls.length < 20) stats.ignoredUrls.push(url);
      }
    } catch (e) {
      console.warn('[capture] attach failed', e);
    }
    return ws;
  }

  WrappedWebSocket.prototype = NativeWebSocket.prototype;
  for (const k of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) WrappedWebSocket[k] = NativeWebSocket[k];
  Object.defineProperty(WrappedWebSocket, 'name', { value: 'WebSocket' });

  try {
    root.WebSocket = WrappedWebSocket;
  } catch (e) {
    console.error('[capture] could not install WebSocket hook', e);
  }

  // --------------------------------------------------------------- page API --
  // Read-only surface for draining/inspecting from DevTools or javascript_tool.
  const api = {
    get stats() {
      return JSON.parse(JSON.stringify({ ...stats, pending: pending.length, ring: ring.length }));
    },
    tail(n = 20, type) {
      const src = type ? ring.filter((e) => e.type === type) : ring;
      return JSON.parse(JSON.stringify(src.slice(-n)));
    },
    combatlog(n = 50) {
      return this.tail(n, 'combatlog');
    },
    // Last n fx events, optionally one subtype: __baiakCapture.fx(10, 'cd') to watch the rotation.
    fx(n = 50, sub) {
      const src = ring.filter((e) => e.type === 'fx' && (!sub || (e.payload && e.payload.t === sub)));
      return JSON.parse(JSON.stringify(src.slice(-n)));
    },
    flush,
    config: CONFIG,
  };
  try {
    root.__baiakCapture = api;
  } catch (e) {
    window.__baiakCapture = api;
  }

  console.log('[baiak capture] installed · session', sessionId, '· sink', CONFIG.sink);
})();
