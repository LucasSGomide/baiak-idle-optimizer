# 21 — Hunt name on every capture

**Depends on:** 19 · **Status:** done · **Estimate:** 3

## Context
- Roadmap 19 made the userscript buffer nothing until **Record** is pressed. The hunt id arrives once,
  in the `joined` frame, when the Colyseus room is joined — so any window opened mid-session records
  a capture with no hunt at all.
- This is a regression, not a gap. It must be fixed, and a capture without a hunt must stop loading
  silently.
- **The recording already names its hunt.** Every wave announcement `log` frame carries the hunt's
  display name:
  ```json
  {"kind":"msg","type":"log","payload":{"text":"{hunt} — wave {w}/{total}{boss}.",
   "params":{"hunt":"Orclops","w":4,"total":10,"boss":""}},"t":1785372488745}
  ```
  The one hunt-less capture on disk has 43 of them, one every ~10s. So the fix is a second resolution
  source in the loader, not a change to what the userscript retains.

## Technical Details:
- **Back-end** — `LoadCaptureUseCase` resolves the hunt from the wave `log` frames when no `joined`
  frame arrived. `joined` stays preferred: it gives the game key directly, the wave log gives only a
  display name.
- **Back-end** — `CaptureFrameMapper` already parses `params.hunt` into `WaveLogParamsType.hunt`
  and the use case discards it. Nothing new to parse; the reading just has to be kept.
- **Back-end** — `Capture` carries a hunt *name* alongside `huntGameKey`, and the repository's
  `resolveHuntId` falls back to a `hunt.name` lookup. Which of the two the aggregate exposes — two
  optional fields, or one tagged "key or name" value — is a design call inside the slice.
- **Back-end** — `LoadCaptureUseCase` rejects a capture that resolves no hunt by either route instead
  of writing a row with a null one. A silent null is what let this ship.
- **Back-end** — no backfill code. One capture on disk is affected and re-loading it is a no-op
  (`load-capture.use-case.ts:125` returns the existing row for a known sha), so the fix is a hand
  `update capture set hunt_id = …` against the Orclops row, or dropping it. `capture.huntId` stays
  nullable.
- **Userscript** — none. The `joined` re-stamp the previous plan called for is dropped; no NDJSON
  line has to stop being literally what the socket sent.
- **Database** — none, unless `huntId` becomes non-null. That is a migration and a separate decision.
- **Dependencies** — none.
- **Seeders** — none. `hunt` already stores `name` next to `game_key`, seeded from `data/hunts.json`;
  all 60 names there are distinct.

### Technical References:
- `packages/api/src/application/write/load-capture.use-case.ts:191` —
  `huntGameKey ??= reading.joined?.huntId`, the only place a hunt is resolved from.
- `packages/api/src/application/write/load-capture.use-case.ts:183` — where `reading.wave` is turned
  into an announcement and its `hunt` is dropped.
- `packages/api/src/application/write/capture-frame.mapper.ts:270` — `readWaveLogParams`, which
  already returns `hunt: readString(params, 'hunt') ?? ''`.
- `packages/api/src/infrastructure/repository/capture.drizzle.repository.ts:574` — `resolveHuntId`,
  today a single `eq(hunt.gameKey, gameKey)` lookup that warns and returns null on a miss.
- `packages/api/src/config/database/schemas/hunt.schema.ts` — `game_key` is uniquely constrained,
  `name` is not.
- `packages/api/src/application/write/capture-frame.mock.ts:50` — `mockJoinedFrame`, the fixture
  every loader spec is built on; the new specs need a wave-log-only capture beside it.
- `.captures/5e84502fee445d48aa70015ee8a1d22b7e888fa04d35a0ad5c8f86e56be9290a.ndjson` — the evidence:
  2939 `fx`, 870 `combatlog`, 46 `log`, zero `joined` — and 43 of those `log` frames say `Orclops`.
- `docs/roadmap/19-recorder-control.md` — the item that introduced the gate, and task 04's criterion
  that `started_at` is the moment Record was pressed.
- `packages/api/src/entry-point/cli/capture-report-markdown.util.ts` — names a report
  `{date}-{hunt}.md`; a hunt-less capture renders as `unknown-hunt`.

### Sources ruled out:
Every frame type in the reference capture was checked for hunt information.
- `offlineInfo.huntId` — reads `wyrm-cave` in a capture recorded in Orclops. It is the offline-bank
  hunt setting, not the room's hunt. **Never use it.**
- `offlineInfo.cleared[]` — a full `{id, name}` table for every hunt, which would bridge display name
  to game key. Only present because the offline panel happened to be open; not dependable. The
  seeded `hunt` table is the same mapping, always available.
- `combatlog[].foe.name` (`Orclops Doomhauler`) and `notify` boss names — mob-to-hunt inference,
  ambiguous where hunts share monsters.
- `fx` — 2939 frames, nothing hunt-related.

## Decisions:
- **`hunt.name` is not unique in the database, and stays that way.** No migration. The name lookup
  warns and resolves nothing when two hunts share a name, which the rejection below turns into a
  refused load. Enforcing uniqueness in the schema was rejected: a future duplicate game name would
  then break the seeder instead of one capture.
- **A capture that resolves no hunt is rejected**, including the zero-wave-announcement case that
  `load-capture.use-case.ts:233` only warns about today. Accepted cost: a short window recorded
  between two waves, with no `joined` frame, is refused outright.
- **A window whose wave logs name two hunts is rejected.** Its waves and events have no single
  correct hunt, and mis-attributing them is worse than losing the recording.

## Blockers:
- ~~**The reproduction needs a real game session.**~~ Closed: a window opened mid-hunt in Orclops was
  recorded and confirmed by hand. Roadmap 19's task 04 manual criterion rested on the same evidence.

## As built
- **Two optional fields, not a tagged value.** `Capture` carries `huntGameKey` and `huntName` side by
  side; `resolveHuntId` tries the key, falls back to the name, and throws when neither resolves. The
  key-miss path falls through to the name rather than failing, which the plan left open.
- **The rejection is split across two layers, because the two failures are visible in different
  places.** "The file names no hunt at all" is the use case (`load-capture.use-case.ts`, before the
  aggregate is built). "The named hunt matches no row, or matches two" is the repository, inside
  `save`'s transaction — a mocked repository cannot see a lookup miss, so that half is integration-
  tested only.
- **`Capture.create` does not enforce the invariant.** Rejecting a hunt-less capture in the aggregate
  would also make the legacy null-`hunt_id` rows unreadable, since `toCapture` rebuilds through the
  same constructor. The rule lives on the write path only.
- **Ambiguity is resolved by `limit(2)`, not by a constraint.** `huntIdWhere` returns a row only when
  exactly one matched, so a duplicate `hunt.name` resolves nothing and the load is refused.
- **The integration harness had been saving captures with no hunt at all.** Fixing that needed a new
  `hunt.schema.integration.mock.ts` (`MOCK_HUNT` + `seedHuntFactory`), wired into the repository, the
  loader and the recording-controller suites. Any future suite that saves a capture must seed its
  hunt.
- **`InMemoryRecordingWindowAdapter` needed no change** — `close()` already propagated. Two specs now
  pin that, and that a rejected load still ends the window. The deadline path still swallows and
  logs, by design.
- **The one stored hunt-less capture was repaired by hand**, not by code:
  `update capture set hunt_id = (select id from hunt where game_key = 'orclops-cave') where …`.
  Re-loading could never have fixed it — `load-capture.use-case.ts` short-circuits on a known sha.
- **Verified in-game.** A window opened mid-hunt in Orclops was recorded and checked by hand, on top
  of the fixtures and the real-Postgres tier. The game does emit the wave-log frame throughout a
  window that never saw `joined`.
