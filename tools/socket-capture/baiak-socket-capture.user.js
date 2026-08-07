// ==UserScript==
// @name         Baiak Idle — Colyseus socket recorder (read-only)
// @namespace    tibia-idle
// @version      2.7.0
// @description  Adds a Record button to the game page and tees every frame received on wss://<host>/rt into the local tibia-idle API while it runs. Observe-only: it never sends a frame to the game, never calls room.send, never touches the tRPC API.
// @author       tibia-idle repo
// @updateURL    https://raw.githubusercontent.com/LucasSGomide/baiak-idle-optimizer/main/tools/socket-capture/baiak-socket-capture.user.js
// @downloadURL  https://raw.githubusercontent.com/LucasSGomide/baiak-idle-optimizer/main/tools/socket-capture/baiak-socket-capture.user.js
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
 * only way in is to already own the WebSocket constructor before the bundle runs. The recorder
 * widget mounts from its own DOM-ready hook precisely so that it cannot delay this.
 *
 * AUTO-UPDATE TRACKS `main`. @updateURL/@downloadURL point at the raw file on the public repo, so a
 * push reaches the browser with no review step in between — and only when @version goes *up*. The
 * tag is the contract, not a decoration: a behaviour change that leaves it alone ships to nobody.
 * `node tools/socket-capture/selftest.mjs` runs in `make check-fast` for exactly this reason.
 *
 * WHAT IT SENDS, AND WHERE: frames go to the local tibia-idle API on 127.0.0.1, and only while a
 * recording window is open there. **No frame is ever sent to the game.** The WebSocket wrapper
 * only listens; `room.send` is never called, and the widget's buttons talk to 127.0.0.1 alone.
 *
 * THE API OWNS THE WINDOW, NOT THIS SCRIPT. Record and Stop are requests; the countdown is polled,
 * not counted locally. A window can end without the page knowing — its deadline passed, or the API
 * restarted — and a poll answering `recording: false` is what stops frames being posted.
 *
 * A poll that *fails* is not that answer. Backgrounding the tab is enough to kill an in-flight
 * fetch, and if a failure ended the window every alt-tab would end a hunt and throw away what was
 * buffered. Unreachable means unknown: the recording continues, frames keep accumulating, and the
 * panel says so. Only a successful poll closes the gate.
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
    // The local tibia-idle API. It owns the recording window, the storage and the loader; there is
    // no second process and no file to load by hand afterwards.
    api: 'http://127.0.0.1:3000',
    recordingPath: '/captures/recording',
    framesPath: '/captures/recording/frames',
    pollMs: 1000,                  // how often the widget asks the API what the window is doing
    flushTimeoutMs: 30000,         // after this a flush is assumed lost and a new one may start
    defaultMinutes: 10,            // matches the API's own default window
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
    // `fx` subtypes to drop. This list was ALL FOUR of effect/projectile/hit/death until the
    // `Prison` diagnostic capture (2026-08-06, 11,091 frames, fxDrop emptied). Every one of those
    // four verdicts had been reached by asking "does it carry damage numbers we do not already
    // have?", and none by asking "does it carry *identity* we do not have?" — the question doc 08
    // turns on. Two of the four carry identity, and the capture is written up there. Measured:
    //
    //   projectile  KEEP. `missileId` IS the ability id the protocol was thought not to have. Four
    //               spells paired to four ids at a median offset of -3 ms, spread 22-31 ms, over
    //               the whole capture. A fifth id matched no cast and sat on the paladin's attack
    //               ticks 79/81 within 200 ms — the basic attack, which is the term attackSpeedPct
    //               and critChance scale and which nothing could isolate before. `no amount
    //               attached` was true and beside the point: joining (toX,toY) to a `hit` recovers
    //               the amount for 191 of 207.
    //   hit         KEEP for `targetId`, a per-mob id. combatlog names a foe by DISPLAY NAME only,
    //               so two Plaguesmiths in one wave were one row; here 5 names resolve to 70
    //               distinct mobs, 1,323 hits matched, zero ids spanning two names. The old verdict
    //               (`subsumed by combatlog`) was right about damage and never claimed this.
    //   effect      DROP, now measured rather than assumed. effectIds 12/42/46 recur across nearly
    //               every cast — party members' effects overlap and damage effects fire per target,
    //               so it partitions nothing. It was also 7,074 of 11,091 frames: 64% of the
    //               capture for no attribution value. This is the expensive one and it is the one
    //               to leave off.
    //   death       DROP, confirmed exactly: 65 frames, keys `t,x,y` only, against 65 combatlog
    //               entries with killed=true. It is the death ANIMATION and has nothing to do with
    //               death-element damage, which is a weapon proc visible in combatlog (the druid's
    //               underworld rod fired 42 death hits against 42 swings, 1:1, median delta 0 ms).
    //
    // Kept costs 17% of frames where all four cost ~80%, and it is what turns hit attribution from
    // a timing inference into a recorded fact.
    fxDrop: ['effect', 'death'],
    verbose: false,                // log every decoded message type to the console
  };

  // Shown in the panel so the running build is readable from the game page, without opening the
  // Tampermonkey dashboard. That matters because auto-update is silent and only fires on a *higher*
  // @version: a diagnostic build that did not land looks exactly like one that did, and the run gets
  // recorded against the wrong filter. This duplicates @version because the metadata block is not
  // readable from the script body without GM_info, which the selftest's sandbox does not provide —
  // `selftest.mjs` asserts the two match, so a bump that updates only one fails the pre-commit hook.
  const VERSION = '2.7.0';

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
    lastClose: null,     // what the API reported the last closed window turned into
    // The two clocks a stalled recording is diagnosed with: if frames are still arriving but
    // nothing is going out, the browser is throttling us; if neither moves, the game went quiet.
    lastFrameAt: null,
    lastPostAt: null,
    // One entry per trip away from the page and back — see the `away` note below.
    awayGaps: [],
  };

  /** Read straight after coming back: "3s ago" on both means nothing stalled. */
  function ago(at) {
    return at === null ? null : Math.round((Date.now() - at) / 1000) + 's ago';
  }

  let pending = [];       // awaiting POST to the API — only ever filled while recording
  const ring = [];        // in-page tail, for manual drain. Never leaves the page.
  let seq = 0;

  // What the API last said. `online === null` means we have not managed to ask yet.
  const window_ = { online: null, recording: false, uuid: null, secondsLeft: null, error: null };

  function record(evt) {
    evt.seq = seq++;
    evt.t = Date.now();
    stats.stored++;
    stats.lastFrameAt = evt.t;

    // The gate. Nothing reaches the network before Record is pressed, and nothing after the window
    // closes — so the capture's start really is the moment the button was pressed.
    if (window_.recording) {
      pending.push(evt);
      if (pending.length > CONFIG.maxBuffer) {
        stats.dropped += pending.length - CONFIG.maxBuffer;
        pending = pending.slice(-CONFIG.maxBuffer);
      }
    }

    ring.push(evt);
    if (ring.length > CONFIG.ringSize) ring.shift();

    if (pending.length >= CONFIG.flushAt) flush();
  }

  // -------------------------------------------------------------------- api --
  let flushing = false;
  let flushStartedAt = 0;

  /**
   * One request to the local API. `onOk` receives the parsed body, or undefined for a 204.
   *
   * GM_xmlhttpRequest is preferred because it is not subject to the page's CORS at all. The fetch
   * fallback covers @grant none: Chrome treats http://127.0.0.1 as a secure origin, and the API
   * answers the private-network preflight, so that path works too.
   */
  function request(method, path, body, onOk, onFail) {
    const url = CONFIG.api + path;
    const json = body === undefined ? undefined : JSON.stringify(body);
    const parse = (text) => {
      try {
        return text ? JSON.parse(text) : undefined;
      } catch (e) {
        return undefined;
      }
    };

    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({
        method,
        url,
        headers: json === undefined ? {} : { 'Content-Type': 'application/json' },
        data: json,
        onload: (r) =>
          r.status >= 200 && r.status < 300
            ? onOk(parse(r.responseText))
            : onFail('HTTP ' + r.status),
        onerror: () => onFail('network error'),
        ontimeout: () => onFail('timeout'),
        timeout: 15000,
      });
      return;
    }

    fetch(url, {
      method,
      headers: json === undefined ? {} : { 'Content-Type': 'application/json' },
      body: json,
      mode: 'cors',
      keepalive: json !== undefined && json.length < 60000,
    })
      .then((r) => (r.ok ? Promise.resolve(r.json()).then(onOk, () => onOk(undefined))
                         : onFail('HTTP ' + r.status)))
      .catch((e) => onFail(String(e)));
  }

  function flush() {
    // A `fetch` has no timeout of its own, and a backgrounded tab can leave one hanging with
    // neither callback ever running. Without this the `flushing` latch would stay closed for the
    // rest of the session and nothing would post again.
    if (flushing && Date.now() - flushStartedAt > CONFIG.flushTimeoutMs) flushing = false;

    if (flushing || pending.length === 0) return;
    // The window closing is what stops frames being posted — including a batch already queued.
    if (!window_.recording) {
      pending = [];
      return;
    }
    flushing = true;
    flushStartedAt = Date.now();
    const batch = pending;
    pending = [];
    request(
      'POST',
      CONFIG.framesPath,
      { frames: batch },
      () => {
        stats.posted += batch.length;
        stats.lastPostAt = Date.now();
        flushing = false;
      },
      (err) => {
        stats.postFailures++;
        stats.lastError = err;
        // Re-queue at the front so nothing is lost while the API is briefly down — unless the
        // window has since closed, in which case there is nowhere for it to go.
        pending = window_.recording ? batch.concat(pending) : [];
        if (pending.length > CONFIG.maxBuffer) {
          stats.dropped += pending.length - CONFIG.maxBuffer;
          pending = pending.slice(-CONFIG.maxBuffer);
        }
        flushing = false;
      }
    );
  }

  /** Adopts what the API says the window is doing. The page never decides this for itself. */
  function applyStatus(status) {
    const wasRecording = window_.recording;
    window_.online = true;
    window_.error = null;
    window_.recording = status ? status.recording === true : false;
    window_.uuid = status && status.uuid ? status.uuid : null;
    window_.secondsLeft = status && typeof status.secondsLeft === 'number' ? status.secondsLeft : null;

    // Opened: state what this recorder is, as the window's first frame. A capture is read months
    // later by code that has to know what it is allowed to expect, and until now the only answer was
    // to infer the recorder's generation from which `fx` subtypes happen to appear — which misreads
    // any build whose filter changed. The filter is written down rather than the version alone,
    // because the version only identifies the filter through a lookup table somebody has to keep
    // correct forever; `fxDrop` describes itself.
    //
    // It goes in the FILE, not in the start request, and that is the whole point. Capture names are
    // supplied at load time and never stored, which is why `.captures/` is not a backup — this must
    // not repeat that.
    //
    // Emitted on the transition so it lands once per window no matter how the window opened: the
    // button, or a poll discovering one this page did not start.
    if (!wasRecording && window_.recording) {
      record({
        kind: 'meta',
        event: 'recorder-config',
        userscriptVersion: VERSION,
        fxDrop: CONFIG.fxDrop.slice(),
        skipTypes: CONFIG.skipTypes.slice(),
      });
    }

    // Closed on the server — a deadline reached, or somebody else stopped it. Whatever is buffered
    // belongs to a capture that has already been stored and parsed, so there is nowhere to put it.
    // Said out loud rather than dropped quietly: a large number here is the deadline expiring while
    // the tab was asleep, which is the one way this design loses frames.
    if (wasRecording && !window_.recording) {
      if (pending.length > 0) {
        console.warn(
          '[baiak capture] the window closed with ' + pending.length +
            ' frames still buffered — that capture is already stored, so they are dropped'
        );
      }
      pending = [];
    }

    render();
  }

  /**
   * A request we could not complete. **This does not stop a recording**, and does not throw away a
   * frame.
   *
   * The API owns the window; failing to reach it means we do not know what the window is doing, not
   * that it closed. Backgrounding the tab is enough to kill an in-flight fetch, and treating that
   * as a close would end a hunt every time you alt-tabbed. Only a *successful* poll saying
   * `recording: false` closes the gate.
   */
  function markOffline(err) {
    window_.online = false;
    window_.error = String(err);
    render();
  }

  function poll() {
    request('GET', CONFIG.recordingPath, undefined, applyStatus, markOffline);
  }

  // ------------------------------------------------------------------ away --
  /*
   * "Leaving the page" is two different events and only one of them is `visibilitychange`.
   *
   * Switching to another Chrome tab hides this one, and that fires. Switching to another
   * *application* does not — the tab stays `visible` and only the window loses focus. On Linux
   * especially: Chrome does no window-occlusion detection there, so a fully covered window still
   * reports itself visible. Watching visibility alone misses the most common way somebody walks
   * away from a hunt.
   *
   * Both matter, because both can break a recording, in two ways with one symptom — the file stops
   * growing:
   *
   *   1. Chrome throttles a backgrounded tab's timers to about once a minute, and can freeze the
   *      tab outright. Frames are still *arriving* (a WebSocket message handler is not throttled)
   *      but nothing is being *sent*.
   *   2. The game itself stops sending. Nothing in this script can help with that.
   *
   * Case 1 is survivable: every frame carries its own `t`, so a late batch still lands with the
   * right timestamps. So this pushes everything out the moment you leave, before the browser can
   * freeze anything, and records what happened across the gap — which is what tells the two cases
   * apart afterwards, from `__baiakCapture.stats.awayGaps`.
   */
  function isAway() {
    if (typeof document === 'undefined') return false;
    if (document.hidden === true) return true;

    return typeof document.hasFocus === 'function' && !document.hasFocus();
  }

  let awayMark = null;

  /** Both events fire for one trip away, so the transition is what acts, not the event. */
  function onAwayChange() {
    if (isAway()) {
      if (awayMark !== null) return;
      awayMark = {
        at: Date.now(),
        stored: stats.stored,
        posted: stats.posted,
        hidden: typeof document !== 'undefined' && document.hidden === true,
      };
      flush();
      return;
    }

    if (awayMark === null) return;

    const mark = awayMark;
    awayMark = null;

    const gap = {
      awaySeconds: Math.round((Date.now() - mark.at) / 1000),
      framesWhileAway: stats.stored - mark.stored,
      postedWhileAway: stats.posted - mark.posted,
      // What was still waiting the instant we got back. This, not `postedWhileAway`, is the number
      // that says whether anything was actually stuck — a batch posted on the way out has not
      // incremented `posted` yet at this point, so `postedWhileAway` reads low even when nothing
      // went wrong.
      bufferedOnReturn: pending.length,
      // What is still waiting a few seconds after getting back, filled in below. Not a delta
      // against `bufferedOnReturn` — frames keep arriving in the meantime, so a difference between
      // the two measures nothing. A small number here means delivery is keeping up, full stop.
      stillBuffered: null,
      hidden: mark.hidden,
    };

    stats.awayGaps.push(gap);
    if (stats.awayGaps.length > 20) stats.awayGaps.shift();

    // The countdown is stale and a poll that failed on the way out is still failed. Re-ask now
    // rather than waiting for the next throttled tick.
    poll();
    flush();

    // The catch-up is asynchronous, so the verdict is not knowable yet. Read it once it has landed
    // and say the whole thing in one line — a stalled hunt should be diagnosable from the console
    // without knowing which property to go and look at.
    setTimeout(() => {
      gap.stillBuffered = pending.length;

      if (gap.awaySeconds < 5) return;

      console.log(
        '[baiak capture] back after ' + gap.awaySeconds + 's · ' + gap.framesWhileAway +
          ' frames arrived while away · ' + gap.bufferedOnReturn + ' waiting on return, ' +
          gap.stillBuffered + ' waiting now',
      );
    }, 4000);
  }

  function startRecording(minutes, name) {
    const durationSeconds = Math.round((Number(minutes) || CONFIG.defaultMinutes) * 60);
    const label = String(name === undefined || name === null ? '' : name).trim();
    const body = { durationSeconds };
    // A blank field means "no name", which is the field being absent — never an empty string, which
    // would land on the row as a name nobody can see.
    if (label !== '') body.name = label;
    // Whatever was seen before the button was pressed belongs to the hunt nobody asked to measure.
    pending = [];
    request('POST', CONFIG.recordingPath, body, applyStatus, markOffline);
  }

  function stopRecording() {
    // Post what is buffered before asking the API to close, so the last seconds are in the file.
    flush();
    request(
      'DELETE',
      CONFIG.recordingPath,
      undefined,
      (result) => {
        stats.lastClose = result || null;
        applyStatus(null);
        console.log('[baiak capture] window closed', result);
      },
      markOffline
    );
  }

  setInterval(flush, CONFIG.flushMs);
  root.addEventListener('beforeunload', flush);

  // Registered here rather than in the widget: leaving has to flush whether or not anything has
  // been rendered yet. All three are needed — `visibilitychange` for another tab, `blur`/`focus`
  // for another window or application, which on Linux is the only signal there is.
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onAwayChange);
  }
  root.addEventListener('blur', onAwayChange);
  root.addEventListener('focus', onAwayChange);
  root.addEventListener('pagehide', flush);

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

  // ----------------------------------------------------------------- widget --
  // A floating panel on the game page. The control belongs where you are while hunting.
  const ui = {
    root: null,
    status: null,
    countdown: null,
    toggle: null,
    minutes: null,
    name: null,
    version: null,
  };

  const PANEL_CSS =
    'position:fixed;left:12px;bottom:12px;z-index:2147483647;' +
    'font:12px/1.4 system-ui,sans-serif;color:#e8e8e8;background:rgba(20,20,24,.92);' +
    'border:1px solid #3a3a44;border-radius:8px;padding:10px 12px;min-width:210px;' +
    'box-shadow:0 4px 16px rgba(0,0,0,.4)';
  // One button, so it can be square and sit at the end of the row without pushing anything out.
  const BUTTON_CSS =
    'font:inherit;padding:4px 10px;border-radius:5px;border:1px solid #4a4a58;' +
    'background:#2a2a34;color:inherit;cursor:pointer;margin-left:auto';
  // Wide enough for three digits plus the number spinners Chrome draws inside the field — at the
  // old 44px a two-digit window length was already clipped.
  const MINUTES_CSS =
    'width:64px;text-align:center;font:inherit;padding:4px 6px;border-radius:5px;' +
    'border:1px solid #4a4a58;background:#2a2a34;color:inherit;cursor:text';
  // The name gets a line of its own at panel width: putting it in the controls row is what forced
  // the row to wrap and the panel to grow past the width it had before the field existed.
  const NAME_CSS =
    'width:100%;box-sizing:border-box;margin-bottom:6px;font:inherit;padding:4px 6px;' +
    'border-radius:5px;border:1px solid #4a4a58;background:#2a2a34;color:inherit;cursor:text';

  function el(tag, css, text) {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mountWidget() {
    if (ui.root || typeof document === 'undefined' || !document.body) return;

    const panel = el('div', PANEL_CSS);
    const title = el('div', 'font-weight:600;margin-bottom:6px', 'Baiak capture (Local)');
    // One row, no wrapping: [minutes] [countdown] [toggle] fits the panel's width, which is what
    // the name field having its own line below buys back.
    const controls = el('div', 'display:flex;gap:6px;align-items:center;margin-bottom:6px');

    ui.minutes = el('input', MINUTES_CSS);
    ui.minutes.type = 'number';
    ui.minutes.min = '1';
    ui.minutes.max = '120';
    ui.minutes.value = String(CONFIG.defaultMinutes);
    ui.minutes.title = 'Window length in minutes';

    // Named here rather than only on the captures screen, because this is the moment the operator
    // knows what the run is for — "respec A" is obvious now and guesswork an hour later.
    ui.name = el('input', NAME_CSS);
    ui.name.type = 'text';
    ui.name.placeholder = 'name (optional)';
    ui.name.title = 'What this run is for — editable later on the captures screen';

    // One button, not two: only ever one of Record/Stop was enabled, so the face says which of the
    // two it is. What it does is read from the API-reported state at click time, never from the
    // glyph — see `render()`.
    ui.toggle = el('button', BUTTON_CSS);
    ui.toggle.addEventListener('click', () => {
      if (window_.recording) stopRecording();
      else startRecording(ui.minutes.value, ui.name.value);
    });

    ui.countdown = el('div', 'font-variant-numeric:tabular-nums;font-size:16px');
    ui.status = el('div', 'opacity:.7');
    // Static, so it is set once here rather than in `render()` — the version cannot change while
    // the page is open, and a re-render every poll second has nothing to say about it.
    ui.version = el('div', 'opacity:.45;font-size:11px;margin-top:4px', 'v' + VERSION);

    controls.appendChild(ui.minutes);
    controls.appendChild(ui.countdown);
    controls.appendChild(ui.toggle);
    panel.appendChild(title);
    panel.appendChild(controls);
    panel.appendChild(ui.name);
    panel.appendChild(ui.status);
    panel.appendChild(ui.version);
    document.body.appendChild(panel);
    ui.root = panel;

    render();
    setInterval(poll, CONFIG.pollMs);
    poll();
  }

  function clock(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
  }

  /**
   * Renders what the API said, never what this script guesses.
   *
   * Being unable to reach the API is shown, but it is **not** a recording state. A window that is
   * open stays open and keeps buffering while the panel says so — an alt-tab is enough to fail one
   * poll, and it must not read as a hunt ending.
   */
  function render() {
    if (!ui.root) return;

    const offline = window_.online === false;

    if (window_.recording) {
      ui.countdown.textContent = window_.secondsLeft === null ? '—' : clock(window_.secondsLeft);
      ui.status.textContent = offline
        ? 'recording · API unreachable, holding ' + pending.length
        : 'recording · ' + stats.posted + ' frames sent';
      face('■', 'Stop recording', false);
      return;
    }

    ui.countdown.textContent = '—';
    ui.status.textContent = offline
      ? 'API offline · ' + CONFIG.api
      : window_.online === null
        ? 'connecting…'
        : 'idle';
    // Nothing recording and nothing to ask: starting a window is the API's call to make.
    face('▶', 'Start recording', offline);
  }

  /** A glyph is not a name, so the label moves with the face — and it is what a test keys on. */
  function face(glyph, label, disabled) {
    ui.toggle.textContent = glyph;
    ui.toggle.title = label;
    ui.toggle.setAttribute('aria-label', label);
    ui.toggle.disabled = disabled;
  }

  // The one thing in this file that cannot move later is the WebSocket swap above; mounting waits
  // for the DOM, which is why it is hooked here rather than done inline.
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountWidget);
    } else {
      mountWidget();
    }
  }

  // --------------------------------------------------------------- page API --
  // Read-only surface for draining/inspecting from DevTools or javascript_tool.
  const api = {
    get stats() {
      return JSON.parse(
        JSON.stringify({
          ...stats,
          pending: pending.length,
          ring: ring.length,
          // The raw timestamps stay above; these are the readable form, which is what anybody
          // diagnosing a stall actually wants to compare.
          lastFrame: ago(stats.lastFrameAt),
          lastPost: ago(stats.lastPostAt),
          away: isAway(),
        }),
      );
    },
    get window() {
      return JSON.parse(JSON.stringify(window_));
    },
    // The same three calls the buttons make, for driving the recorder without the widget.
    startRecording,
    stopRecording,
    poll,
    mountWidget,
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

  console.log('[baiak capture] installed · session', sessionId, '· api', CONFIG.api);
})();
