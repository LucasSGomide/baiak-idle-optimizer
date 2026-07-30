# 21 — Hunt name on every capture

**Depends on:** 19 · **Status:** not-started · **Estimate:** 3

## Context
- Roadmap 19 made the userscript buffer nothing until **Record** is pressed. The hunt id arrives once,
  in the `joined` frame, when the Colyseus room is joined — so any window opened mid-session records
  a capture with no hunt at all.
- This is a regression, not a gap. It must be fixed, and a capture without a hunt must stop loading
  silently.

## Technical Details:
- **Userscript** — keep the last `joined` payload outside the recording gate and post it as the
  window's first frame, re-stamped at the moment Record was pressed. Nothing else from before Record
  is retained, so `started_at` stays the button press.
- **Back-end** — `LoadCaptureUseCase` rejects a capture that resolves no hunt instead of writing a
  row with a null one. A silent null is what let this ship.
- **Back-end** — decide what happens to the hunt-less captures already stored. `capture.huntId` is
  nullable, so they loaded without complaint.
- **Userscript** — `selftest.mjs` gains the case that matters: a window opened *after* the room
  joined still posts a `joined` frame first.
- **Database** — none, unless `huntId` becomes non-null. That is a migration and a separate decision.
- **Dependencies** — none.
- **Seeders** — none.

### Technical References:
- `packages/api/src/application/write/load-capture.use-case.ts:191` —
  `huntGameKey ??= reading.joined?.huntId`, the only place a hunt is resolved from.
- `tools/socket-capture/baiak-socket-capture.user.js:243` — `if (window_.recording)`, the gate that
  drops the frame.
- `packages/api/src/application/write/capture-frame.mapper.ts:288` — reads the `joined` frame;
  returns undefined for anything else.
- `packages/api/src/application/write/capture-frame.mock.ts:50` — `mockJoinedFrame`, the fixture
  every loader spec is built on.
- `.captures/5e84502fee445d48aa70015ee8a1d22b7e888fa04d35a0ad5c8f86e56be9290a.ndjson` — the evidence:
  2939 `fx`, 870 `combatlog`, 46 `log`, and zero `joined`.
- `docs/roadmap/19-recorder-control.md` — the item that introduced the gate, and task 04's criterion
  that `started_at` is the moment Record was pressed.
- `packages/api/src/entry-point/cli/capture-report-markdown.util.ts` — names a report
  `{date}-{hunt}.md`; a hunt-less capture renders as `unknown-hunt`.

## Blockers:
- **Re-stamping the `joined` frame makes one NDJSON line not literally what the socket sent.** The
  alternative is bounding `startedAt` on the first non-`joined` frame in
  `load-capture.use-case.ts:191`, which touches every capture-bounds spec in
  `load-capture.use-case.test.ts`. Pick one before writing code.
- **The already-stored hunt-less captures have no recoverable hunt.** Nothing in the file names it,
  and `capture.huntId` is nullable. Backfilling by hand or dropping them is a decision, not a
  detail.
- **The reproduction needs a real game session.** Task 04's manual criterion in roadmap 19 is still
  open for the same reason: `selftest.mjs` can prove the frame is posted, not that the game sends
  `joined` when it is believed to.
