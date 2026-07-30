# 19 — Recorder control from the game page

**Depends on:** 04 · **Status:** done · **Estimate:** 8

## Context
- One terminal run records one capture: `sink.py` arms on the first combat frame and exits when the
  window closes. Every capture costs a trip to the terminal, then a second trip for `capture-load`.
- The userscript already runs on the game page and already posts frames over HTTP. The control
  belongs where you are while hunting, not behind an alt-tab.
- Python leaves the repo with this item. The sink is a second runtime, a second CORS surface and a
  second file convention for something the API already does better — it owns storage, the loader and
  the schema. The userscript posts to the API instead, and pressing **Stop** ends with rows in
  Postgres rather than a file someone still has to load.

## Technical Details:
- **Back-end** — `POST /captures/recording` starts a window: it mints a uuid, opens
  `packages/api/temp/captures/<uuid>.ndjson`, and arms a deadline. `DELETE /captures/recording`
  stops it early. `GET /captures/recording` reports `recording`, `secondsLeft` and the uuid, so the
  widget renders state it is told rather than state it infers.
- **Back-end** — `POST /captures/recording/frames` appends a batch of frames to the open window's
  temp file. Raw NDJSON only; nothing is parsed until the window closes.
- **Back-end** — window state (uuid, deadline, started-at) lives in memory in a single injectable
  holding at most one open window. A second `POST /captures/recording` while one is open is a 409.
- **Back-end** — the deadline is enforced by a server-side timer, not by the browser: a tab closed
  mid-hunt still finalises. Default duration **10 minutes**, overridable per window in the start
  body.
- **Back-end** — closing a window (stop or timer) calls `LoadCaptureUseCase`, which stores the temp
  file under its sha256, parses it and writes the capture. The temp file is deleted once the store
  succeeds — the content-addressed copy is the only kept one.
- **Back-end** — `LoadCaptureUseCase.execute` no longer takes an arbitrary path. Its source is always
  the temp folder, addressed by the window's uuid.
- **Back-end** — temp files left behind by a crash or restart are deleted on boot. A window with no
  in-memory state is unfinishable, so the file is disregarded, not recovered.
- **Back-end** — `CapturePort` grows an append verb: create-if-missing, append lines, and a delete.
  `LocalCaptureAdapter` implements it against `CAPTURE_TEMP_ROOT`; `store()` and `readLines()` are
  unchanged and still content-address under `CAPTURE_STORAGE_ROOT`.
- **Back-end** — sha256 stays the capture's natural key and `capture.id` stays a bigint identity.
  The uuid is a temp filename only; it is never persisted.
- **Back-end** — CORS: the game page is `https://baiakidle.com` calling `127.0.0.1`, which preflights
  for `Access-Control-Allow-Private-Network`. `WEB_ORIGIN` covers the app, not the game page, so the
  ingest routes need their own origin allowance.
- **Userscript** — a floating widget on `baiakidle.com`: a record button with a duration, a stop
  button, a live countdown polled from `GET /captures/recording`, and an "API offline" state.
- **Userscript** — the script gates. It buffers nothing to the network until **Record** is pressed
  and drops whatever it accumulated before that, so the capture's `started_at` is the moment the
  button was pressed. Frames stop being posted the moment the window closes.
- **Userscript** — the widget only ever calls the local API. **No frame is sent to the game** — the
  read-only line in `docs/explorations/README.md` is not crossed, and neither is the memory
  `no-frames-sent-to-game`.
- **Userscript** — mounting waits for a DOM-ready hook. The `@run-at document-start` constructor
  swap must not be delayed by it; that is the one thing in the file that cannot move later.
- **Removed** — `tools/socket-capture/sink.py`, the `socket-capture`, `capture-load` and
  `capture-report` make targets, `load-capture.cli.ts` and `capture-report.cli.ts`, and
  `CAPTURE_SOURCE_ROOT`. `selftest.mjs` stays — it is Node, and it is the only check on the
  userscript's decoding.
- **Removed** — the capture report loses its only caller when `capture-report.cli.ts` goes. The DAO,
  use case and markdown util stay in place, unreferenced, until roadmap 20 puts them behind a screen.
- **Database** — none. No schema or migration change.
- **Dependencies** — none. No new package in either workspace.
- **Seeders** — none.

### Technical References:
- `packages/api/src/application/write/load-capture.use-case.ts:97` — `execute(sourcePath)`, the
  signature that becomes uuid-addressed, and `:98` where `store()` is called before anything parses.
- `packages/api/src/application/port/capture.port.ts` — `store()` / `readLines()`, the interface
  gaining the append and delete verbs.
- `packages/api/src/infrastructure/adapter/capture.local.adapter.ts` — the implementation being
  extended; `pathFor()` is the sha256 naming that the temp path must not reuse.
- `packages/api/src/config/environment.config.ts` — `CAPTURE_STORAGE_ROOT` stays,
  `CAPTURE_SOURCE_ROOT` goes, `CAPTURE_TEMP_ROOT` arrives. Read through the config module only
  (non-negotiable 4).
- `packages/api/src/entry-point/http/interceptor/transaction.interceptor.ts` — one transaction per
  request; the frame-append route touches no database and must not pay for one.
- `tools/socket-capture/baiak-socket-capture.user.js:9` — `@run-at document-start`, and the
  `@connect` / `@grant GM_xmlhttpRequest` header that the new port has to be added to.
- `tools/socket-capture/selftest.mjs` — the existing check the userscript changes must keep passing.
- `tools/socket-capture/README.md` — written around one process per capture; rewritten around the
  widget.
- `docs/explorations/README.md` — "The line this folder does not cross: no frame is ever sent to the
  game".
- `docs/explorations/05-deployed-capture-ingestion.md` — the deployed story, deliberately untouched.

## As built
- All five tasks landed on 2026-07-29. What the breakdown learned that the plan did not say is
  below.
- **The window holder is a port and an adapter, and that was forced, not preferred.** The expiry
  timer has to reach `LoadCaptureUseCase`, and a use case may never import another use case
  (gotcha #4) — so the class owning the timer cannot be one, and cannot live in `application/`
  either, because oxlint blocks that import from anywhere under it. It is
  `application/port/recording-window.port.ts` ←
  `infrastructure/adapter/recording-window.memory.adapter.ts`, which also puts the transaction in
  the right place: the timer fires with no request, so nothing has opened one for it. The port
  restates the loader's result as `RecordingCloseType` for the same import rule.
- **`pg` was reaping the connection the deadline needed.** The timer path failed with "Client was
  closed and is not queryable" every time — pg's default `idleTimeoutMillis: 10000` closes an idle
  client, and a checkout racing that removal is handed one already ending. It only shows up after a
  quiet spell, which is exactly the shape of a ten-minute window on an otherwise idle API.
  `database.module.ts` now passes `idleTimeoutMillis: 0`. Nothing about recording is special here —
  any deferred work would have hit it.
- **Keeping the interceptor off a route needed a decorator.** `@SkipTransaction()` +
  `Reflector.getAllAndOverride` in `transaction.interceptor.ts`. Global-with-an-opt-out is
  deliberate: opt-in would eventually be forgotten and silently autocommit.
- **A `@Body()` DTO must stay a value import.** Oxlint's `consistent-type-imports` wants `import
  type` for a class used only in a parameter position, which erases the metadata `ValidationPipe`
  reads the shape from — the route silently stops validating. `@ApiBody({ type: X })` keeps it a
  value and improves the spec at the same time.
- **The frames body is JSON, not raw NDJSON text.** `{ frames: object[] }`, each element
  re-serialised to one line. Raw text would have needed a Fastify content-type parser and would not
  have generated a usable contract; the elements are deliberately unvalidated, so the wire format
  can change without this API caring.
- **`capture:load` did not survive after all.** Task 02 repointed it at a uuid and task 05 deleted
  it, exactly as planned — but its spec had pinned path resolution that no longer exists, so the
  test was rewritten before being deleted rather than being carried along broken.
- **Two existing specs encoded the world this item changed.** `report-parity.test.ts` asserted
  `sink.py` *exists* ("not being retired"); it now asserts the folder is Python-free.
  `report-parity.integration.test.ts` loaded two 37 MB captures by path — they are gitignored real
  hunts, and the loader deletes its source, so the spec copies them into a throwaway temp root
  first rather than consuming them.
- **The markdown renderer kept its coverage.** `capture-report.cli.integration.test.ts` was the
  only thing exercising `capture-report-markdown.util.ts`, so it gained
  `capture-report-markdown.util.test.ts` — driven off `mockCaptureReportDaoFactory` through
  `toCaptureReport`, with no use case involved.
- **Python did not fully leave the repo.** `tools/` is Python-free and no make target invokes
  `python3`, but six `.py` files remain in the knowledge-base half CLAUDE.md keeps: the four
  `scripts/` reference-data extractors and the `character-snapshot` / `tibia-idle-build` skills.
  Retiring those is a separate decision.
- **`selftest.mjs` grew a stub DOM and a stub API**, so it now covers the gate as well as the
  decoder: nothing posted before Record, nothing pre-Record flushed into the window, the
  `globalThis.WebSocket` swap happening before any DOM-ready hook, a poll reporting
  `recording: false` stopping the posting with no Stop pressed, and a failed poll rendering offline.

## Blockers:
- **Resolved — frames outside a window.** The userscript gates and posts nothing until Record is
  pressed; the pre-Record buffer is dropped. `POST /captures/recording/frames` with no window open
  is a 409 that should not fire in practice.
- **Resolved — duration precedence.** 10 minutes is the default, carried in the start body and
  overridable per window. There is no CLI flag left to conflict with.
- **Resolved — widget mount timing.** The widget mounts from its own DOM-ready hook; the
  `document-start` WebSocket swap runs first and unchanged.
- **Deployment is explicitly out of scope.** In-memory window state and a local temp folder mean the
  recorder only works with the API running on the machine you hunt from. Nothing deploys today, and
  the deployed story stays [exploration 05](../explorations/05-deployed-capture-ingestion.md).
- **Roadmap 20 is written against the world this item deletes** — it scans `CAPTURE_SOURCE_ROOT` for
  unloaded `.ndjson` files, which stop existing once recording writes straight into the API. It needs
  re-planning after this ships, and it is also where the capture report finds a caller again.
