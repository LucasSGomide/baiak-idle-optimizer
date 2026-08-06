# 04 — Capture ingestion

**Depends on:** 01, 02, 03 · **Status:** done · **Estimate:** 10

## Context
- Captures are 30–40 MB NDJSON files that only `report.py` can read. This feature loads them into
  queryable tables at **wave grain** — the segment boundaries the game itself announces — so combat
  can be sliced by wave, by boss vs trash, and by the character state that was live. It also records
  the server multipliers and events active at capture time, without which cross-time comparison is
  unsound.

## Technical Details:
- **Back-end** — CLI command `capture:load <file.ndjson>` under `entry-point/cli/`. Not an HTTP
  upload: `docs/architecture-api.md` already has a CLI layer and a 37 MB body through Fastify on
  Lambda is the wrong shape.
- **Back-end** — streaming NDJSON parser; the loader must tolerate **both** userscript versions —
  v1.2.0 captures still contain `effect`/`projectile`/`hit`/`death`, v1.3.0 drops them.
- **Back-end** — wave segmentation from `log` frames (`{hunt, w, total, boss}`); `boss: " (BOSS)"`
  marks the stage boss on wave 10 of 10. ~500 waves per 2h capture.
- **Back-end** — actor resolution: `combatlog` identifies the actor by vocation string only, `fx`
  by `memberId`/`slot`. Both resolve to a character because the game forbids two characters of the
  same vocation in one party. Verified: `exura sio` (slot 1) = 576 casts = 576 `healOther`.
- **Database** — `capture` (file sha256, started_at, ended_at, hunt_id, `game_snapshot_id`,
  `start_snapshot_id`, `end_snapshot_id`, userscript version).
- **Database** — `wave(capture_id, cycle, wave_no, is_boss, started_at, ended_at)`.
- **Database** — `combat_event(wave_id, character_id, kind, foe_name, monster_id, element, amount,
  hp, mana, crit, fatal, killed, at)` — kinds `dealt | taken | healOther | healSelf | potion`.
- **Database** — `cast_event(wave_id, character_id, words, cd_ms, gcd_ms, group, at)` from `fx.cd`;
  `attack_tick(wave_id, character_id, interval_ms, at)` from `fx.atk`; `yield_event` from
  `fx.xp` / `fx.gold`; `levelup_event` from `fx.levelup`.
- **Database** — volume budget: ~28k rows/hour of play; 100 hours ≈ 2.8M rows. Raw NDJSON stays on
  disk with its hash recorded, so anything dropped is re-derivable.
- **Front-end** — capture list with hunt, duration, character state and a heterogeneity warning.
- **Seeders** — none.

### Technical References:
- `tools/socket-capture/internals.md` — wire format, sharded socket path (`/rt2-9/…`), plain msgpack.
- Userscript v1.3.0 `fxDrop = ['effect','projectile','hit','death']` — a denylist, so an unknown new
  subtype survives and shows up in `stats.byFx`.
- `combatlog` entry kinds and fields: `dealt {voc, foe, amount, el, crit, fatal, killed}`,
  `taken {voc, foe, el, mana, hp, crit}`, `healOther {voc, target, amount}`, `healSelf {voc, amount}`,
  `potion {voc, amount, mana}`.
- `fx.cd` = `{slot, words, cd, group, gcd}`, e.g. `exori dir san` cd 4000 gcd 2000 group `attack`.
- `fx.atk` = `{memberId, cd}` — measured auto-attack interval, e.g. 1606.43 ms.
- `foe.name` is the **display** name (`Glooth Bandit`), joinable to `monster.name`; boss variants
  append ` Boss` and have no monster row — see doc 12.
- `joined` frame carries `{huntId, wave, group}`; one hunt per capture observed so far.
- Mid-capture state changes are real: 8 `levelup` frames in one 123-minute capture, and imbuements
  can expire mid-run. Start and end snapshots detect both.
- Observed rates: 33,768 combatlog entries / 123 min; 511 waves; ~14 s per wave.
- `docs/knowledge-base/README.md` ("Reading a measurement record") — fixed 15-minute window starting at the first combat frame, naming rules.

## Open gap
- ~~**`GET /captures` does not exist.**~~ — **absorbed into scope.** The whole write path shipped
  (tasks 01–04), but this item's Technical Details never listed a read endpoint, so the front-end
  capture list (task 05) had no generated client to bind to. Rather than leave 05 blocked, the read
  slice is now `docs/tasks/04-capture-ingestion/06-capture-read-endpoint.md` and 05 depends on it.
  It is plumbing over columns that are already populated.

## As built
What the breakdown learned that the plan above did not already say. The task folder is gone; this is
the record.

- **The roster is derived per capture, not configured.** `capture_member` maps the game's
  `memberId`/`slot` onto a character with the signal that resolved it and its vote count, so
  "resolved by 2000 clean votes" stays distinguishable from "resolved by one stray levelup" when a
  downstream number looks wrong. A member no signal resolved keeps a null `character_id` rather than
  a guess.
- **`combat_event.mana` is overloaded by design.** On `potion` it is the amount *restored*; on
  `taken` it is mana *drained* by a foe. Spell costs are not in the wire format at all, so "mana
  spent" is not measurable from a capture — roadmap 05 splits the column into `mana_restored` and
  `mana_drained` rather than inventing it.
- **`fx.heal` is not healing.** Its 13,642 frames in the reference capture are passive regen at
  1–2 hp (`targetId` 0) plus a duplicate of the 2,526 druid potion entries, so it is not persisted
  at all. Healing comes from `combatlog` only: `healOther` 824, `healSelf` 36.
- **`GET /captures` was split out rather than folded into the front-end task.** A front-end task
  that invents a controller is a task that skipped review; the read slice became its own task.
- **A capture's `start_snapshot_id` is one snapshot, not party state** — whichever member snapshotted
  most recently. The list row therefore shows a party level *range* over the roster's start-bracket
  snapshots.
- **A nullable `@ApiProperty` must state its `type`** or the generated client silently loses it.
  That cost real time here and is now gotcha #7.

## Blockers:
- ~~Decide capture file storage~~ — **resolved**: local disk path with the sha256 as identity,
  behind a `CaptureStorage` interface with a local-disk implementation injected by token. An S3
  implementation later is a new class and a provider swap, no call-site change.
- ~~A capture whose start and end snapshots disagree must be handled~~ — **resolved**: **flag, do
  not split**. One capture row with `is_heterogeneous`, a reason and the change timestamp; splitting
  fractures wave boundaries that straddle the event.
- ~~`fx` actor resolution~~ — **resolved**: the capture file never declares its party roster, and the
  party order can change between runs, so `memberId`/`slot` cannot come from configuration. It is
  re-derived per file by a vote over co-timed `combatlog` vocations (±50 ms, ambiguous windows
  discarded — 1894/0 and 2056/0 on the reference captures), corroborated by the `fx.heal` target-name
  and `fx.levelup` log-name signals, and persisted in `capture_member` with the method and vote
  count. `slot`, `memberId` and `targetId` are one shared index space. See task 03.
