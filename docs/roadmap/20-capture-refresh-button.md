# 20 — Capture refresh button

**Depends on:** 04, 16 · **Status:** not-started · **Estimate:** 3

## Context
- A finished recording sits as a file until you run `make load-capture` in a terminal. The captures
  screen cannot show what it does not know about.
- Split from doc 18: character sync works anywhere, this reads local disk. They share a pattern, not
  a constraint.

## Technical Details:
- **Back-end** — `POST /captures/import` scans `CAPTURE_SOURCE_ROOT` and loads every `.ndjson` not
  already stored, returning loaded and skipped counts.
- **Back-end** — `LoadCaptureUseCase.execute` takes a **file path or a directory**; a directory loads
  every unloaded file in it. One use case, one public method — a batch use case calling the single
  one would violate non-negotiable 2.
- **Back-end** — already-loaded files are skipped by sha256. `CapturePort.store()` is idempotent and
  `capture` is keyed by sha256, so the check is a lookup, not a re-parse of a 37 MB file.
- **Back-end** — the directory scan is non-recursive and ignores anything that is not `.ndjson`; an
  unreadable or malformed file fails that file and the run continues, reported in the response.
- **Front-end** — a refresh button on `captures.page.tsx` that invalidates the captures query on
  success and shows the returned counts.
- **Front-end** — pending and failure states. Counts render exactly as returned; the front-end
  derives nothing (non-negotiable 9).
- **Front-end** — `make codegen` re-emits `openapi.json` and the web client, both committed.
- **Database** — none. No schema or migration changes.
- **Dependencies** — none.
- **Seeders** — none.

### Technical References:
- `packages/api/src/entry-point/cli/load-capture.cli.ts` — the CLI shell, and where the bare
  filename resolution added in `53ead89` lives.
- `packages/api/src/config/environment.config.ts:42,52` — `CAPTURE_STORAGE_ROOT` (where files are
  put) and `CAPTURE_SOURCE_ROOT` (where they are read from), read through the config module only
  (non-negotiable 4).
- `packages/api/src/application/port/capture.port.ts` — `store()` returns the sha256 and is
  idempotent; the only supported read is a line stream, which the directory mode must not break.
- `packages/api/src/entry-point/http/interceptor/transaction.interceptor.ts` — one transaction per
  request; see the blocker below for why that matters here and not in doc 18.
- `packages/api/src/entry-point/http/mapper/target-context.mapper.ts` — the mapper pattern to follow;
  no static DTO factory (doc 17 drift note).
- `packages/web/src/features/capture/pages/captures.page.tsx` — the screen gaining the button.
- `docs/explorations/05-deployed-capture-ingestion.md` — the deployed story, deliberately out of
  scope here.

## Blockers:
- **One transaction per request versus one per file.** `transaction.interceptor.ts` opens a single
  transaction for the whole request, so importing ten captures is one long transaction and a failure
  on the tenth rolls back the first nine. Loading a 37 MB capture is not fast. Either the endpoint
  imports one file per call and the front-end loops, or the interceptor is bypassed for this route —
  both are worse than they sound and the choice has to be made before the endpoint is written.
- **This reads local disk, so it only works with the API running on the same machine as
  `tools/socket-capture/captures/`.** Deliberately not solved here — nothing deploys today (no
  `sst.config.ts`, no `entry-point/lambda/`), and the deployed story is
  [exploration 05](../explorations/05-deployed-capture-ingestion.md).
