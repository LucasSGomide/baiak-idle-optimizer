# 19 — Recorder control from the game page

**Depends on:** — · **Status:** not-started · **Estimate:** 4

## Context
- One terminal run records one capture: the sink arms on the first combat frame and exits when the
  window closes. Every capture costs a trip to the terminal.
- The userscript already runs on the game page and already talks to the sink. The control belongs
  where you are while hunting, not behind an alt-tab.

## Technical Details:
- **Recorder** — the sink becomes long-lived: `watchdog` closes the *window* and keeps serving
  instead of calling `server.shutdown()`. `ctrl-c` stays the only way it exits.
- **Recorder** — `POST /start {duration}` arms a window; `POST /stop` closes it early and finalises
  the file. Arming on the first combat frame becomes the fallback for when nothing has started a
  window, so the current README flow keeps working unchanged.
- **Recorder** — `GET /health` gains `recording`, `seconds_left` and `session`, so the widget renders
  state it is told rather than state it infers.
- **Recorder** — each window writes its own `.ndjson`; starting a second window after a first does
  not append to the first one's file.
- **Recorder** — CORS is already permissive enough (`Access-Control-Allow-Origin: *` plus
  `Access-Control-Allow-Private-Network: true`), so the game page can call `127.0.0.1:8787` with no
  new transport and no proxy.
- **Userscript** — a floating widget on `baiakidle.com`: a record button with a duration, a stop
  button, and a live countdown polled from `/health`. It shows "recorder offline" when the sink is
  not up.
- **Userscript** — the widget only ever calls the local sink. **No frame is sent to the game** —
  the read-only line in `docs/explorations/README.md` is not crossed, and neither is the memory
  `no-frames-sent-to-game`.
- **Back-end** — none. No `packages/api` change; this is `tools/` only.
- **Database** — none.
- **Dependencies** — none. `sink.py` stays standard-library-only.

### Technical References:
- `tools/socket-capture/sink.py:138` — where the window arms on the first combat frame today.
- `tools/socket-capture/sink.py:159-178` — `watchdog`, which calls `server.shutdown()` at the end of
  the window; this is the line that makes one process equal one capture.
- `tools/socket-capture/sink.py:76-81` — the CORS headers, including
  `Access-Control-Allow-Private-Network`, already present.
- `tools/socket-capture/sink.py:98-107` — the existing `GET /health` payload being extended.
- `tools/socket-capture/sink.py:59-70` — `handle_file`, which opens one file per session name; a
  second window needs a distinct name.
- `tools/socket-capture/baiak-socket-capture.user.js` — the script gaining the widget; it already
  buffers up to 50,000 events and retries, so a paused window must not silently drop that buffer.
- `tools/socket-capture/README.md` — steps 1–4 are written around one run per capture and need
  rewriting; the "leave this terminal open" warning changes meaning.
- `docs/explorations/README.md` — "The line this folder does not cross: no frame is ever sent to the
  game", and the `BANIDO` / `lastFp` enforcement note behind it.
- `tools/socket-capture/selftest.mjs` — the existing check the userscript changes must keep passing.

## Blockers:
- **What happens to frames arriving outside a window is undecided.** Today every posted event is
  written (`sink.py:109-152`); with an explicit start, events before the first `/start` either get
  dropped or land in a scratch file. Dropping them silently is how a capture ends up short of the
  first minute of a fight.
- **`make socket-capture duration=30m` becomes ambiguous** once the widget also sets a duration.
  Decide which wins, or the flag becomes a default the button overrides — `README.md:44` documents
  the flag as the way to change the window.
- **The script is `@run-at document-start`** (`baiak-socket-capture.user.js:9`) because it must own
  `globalThis.WebSocket` before the game bundle evaluates. There is no DOM to mount a widget into at
  that point, so the widget needs its own ready hook without delaying the constructor swap — which
  is the one thing in the file that cannot be moved later.
- The header's `@grant GM_xmlhttpRequest` puts the script in Tampermonkey's sandbox; `@connect` is
  already `127.0.0.1` and `localhost`, so `/start` and `/stop` need no new permission. The
  `@description` claiming it "never sends a frame" stays true — it sends to the sink, not the game —
  but the version and wording should be updated with the widget rather than left to imply no UI.
