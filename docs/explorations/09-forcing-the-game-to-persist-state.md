# 09 — Getting a fresh snapshot without reloading the tab by hand

**Depends on:** — · **Verdict:** viable, not yet spiked · **Estimate:** 4

## Context
- The game holds character state in the live session and only writes it back **on reconnect**, so
  `characters.list` serves a stale build until the tab is hard-reloaded. `stat-weights.md`
  §*Recording protocol* documents it: respec → hard-reload → `make character-snapshot` → confirm a
  **new** row was created → record.
- Every step of that is manual, and skipping one records the wrong independent variable. It has
  already cost runs: captures 5–10 all link a single start snapshot because the respec was never
  witnessed, and they are unusable.
- It is still costing them. Snapshot 80, taken 91 ms into capture 87, is missing `critDmg`, `melee`
  and the `critChance 5` row that snapshots 79 and 81 both carry — it caught the character sheet
  mid-weapon-swap. Snapshot 81 is the only honest description of that run.
- **This is not the same defect as roadmap 53.** That one is a storage bug: `captured_at` moves, so
  frozen links rot. This one is about getting a *correct* snapshot in the first place. Fixing either
  leaves the other standing.
- The whole point is to explore the angles before building one. The obvious one — have the
  userscript force a reload — is not obviously the cheapest, and one of the alternatives could
  remove the need entirely.

## Technical Details:
- **Userscript** — reload on Record, resume after load. The script hooks the `WebSocket`
  constructor at document-start, so it is installed before the game's socket opens; reload-then-record
  is the order that already works today by hand. The intent has to survive the reload
  (`localStorage`), and the window must not be opened until the socket is live.
- **Userscript** — the Stop side is harder and may not be worth it. Reloading after a capture closes
  is safe for the buffer, but the end-snapshot then has to attach to an **already-closed** capture,
  and no endpoint re-links one. `capture.end_snapshot_id` is written at load time only.
- **Observation first** — nobody has checked whether the game **ever** persists without a reload: on
  a timer, on level-up, on wave completion. If it does, the whole problem is "wait", not "reload".
  This is passive, costs nothing, and could delete the other three options.
- **Linking** — snapshot **after** the run instead of before. If the server persists on reconnect,
  a reload + snapshot taken immediately after a run describes the build *during* it, provided
  `is_heterogeneous` is false — which the loader already decides. Snapshot 79 is exactly this for
  capture 86: taken one second after it ended, and correct for it.
- **Guard** — the userscript sees the true live build on the socket. Comparing it against what the
  API returned turns a silently stale snapshot into a loud refusal. Fixes nothing; stops bad data
  entering.
- **Off the table** — forcing a socket reconnect without a page reload. It would work and it crosses
  the line this folder holds: no frame is ever originated. A page reload is not a frame, so the
  reload options stay inside it.

### Technical References:
- `docs/knowledge-base/stat-weights.md` §*Recording protocol* — the manual sequence and why the
  reload is load-bearing (`cf-cache-status: DYNAMIC`, so not an HTTP cache).
- `docs/knowledge-base/stat-weights.md` §*Data index* — captures 5–10, lost to a witnessed-respec
  failure.
- `tools/socket-capture/` — the userscript, its `@run-at document-start` hook and its recording
  window lifecycle.
- `packages/api/src/application/write/load-capture.use-case.ts:171` — `link()`, which writes
  `end_snapshot_id` at load time and never again.
- `packages/api/src/entry-point/cli/snapshot-characters.cli.ts` — `make character-snapshot`.
- `docs/roadmap/53-snapshot-links-decay-as-captured-at-moves.md` — the storage half of the snapshot
  problem, independent of this.
- `docs/explorations/README.md`, *The rule boundary* — no frame is ever sent to the game.

## Blockers:
- **Whether the game self-persists is unknown**, and it decides which of the four angles is worth
  building. Nothing in `tools/socket-capture/internals.md` records a persist frame, and the absence
  of a note is not evidence either way.
- **A reload mid-session may lose buffered frames.** The recording window holds frames in memory and
  posts them in batches (`recording-window.memory.adapter.ts`), so a reload between a batch and its
  post drops whatever was held. Whether Record-then-reload can be ordered to avoid that is exactly
  what a spike would answer.

## Findings
- Not yet spiked. What is established: the reload works and is the only known way to force the
  write-back; the mechanism is a session write-back on reconnect, not an HTTP cache
  (`cf-cache-status: DYNAMIC`, no `cache-control`).
- Evidence the manual protocol leaks: snapshot 80 (2026-08-08, capture 87) is missing `critDmg`,
  `melee` and `critChance 5` against its neighbours 79 and 81 — a snapshot taken 91 ms after a
  weapon swap, before the sheet had settled. A snapshot can be fresh and still wrong, so "confirm a
  new row was created" is a necessary check and not a sufficient one.
