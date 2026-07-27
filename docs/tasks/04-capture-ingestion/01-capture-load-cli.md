# 01 — `capture:load` CLI, streaming parser and wave segmentation

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** back-end · **Depends on:** —

## Context
- The spine every other slice hangs off: one command that streams a 30–40 MB NDJSON file, cuts it
  into the waves the game itself announces, and records the file's identity. It ends with a capture
  loading into two tables and nothing else — green and useful on its own.

## Technical details
- **Back-end** — CLI command `capture:load <file.ndjson>` under `entry-point/cli/`. Not an HTTP
  upload: `docs/architecture-api.md` already has a CLI layer and a 37 MB body through Fastify on
  Lambda is the wrong shape.
- **Back-end** — streaming NDJSON parser; the loader must tolerate **both** userscript versions —
  v1.2.0 captures still contain `effect`/`projectile`/`hit`/`death`, v1.3.0 drops them. Unknown
  frame types are skipped, never fatal.
- **Back-end** — wave segmentation from `log` frames (`{hunt, w, total, boss}`); `boss: " (BOSS)"`
  marks the stage boss on wave 10 of 10. ~500 waves per 2h capture, ~14 s each.
- **Back-end** — raw NDJSON stays on disk with its sha256 recorded, so anything dropped is
  re-derivable. Storage is behind a `CaptureStorage` interface with a **local-disk implementation**
  injected by token — an S3 implementation later is a new class and a provider swap, no call-site
  change. The root path is read through the `config` module, never `process.env` (non-negotiable 4).
- **Database** — `capture` (file sha256, started_at, ended_at, hunt_id, `game_snapshot_id`,
  `start_snapshot_id`, `end_snapshot_id`, userscript version). The three snapshot FKs are created
  nullable here and populated by task 04.
- **Database** — `wave(capture_id, cycle, wave_no, is_boss, started_at, ended_at)`, cascading on
  capture delete.
- **Back-end** — sha256 is the capture's natural key: re-loading the same file is a no-op, not a
  duplicate. `joined` frame carries `{huntId, wave, group}`; one hunt per capture observed so far.
- **Back-end** — domain `Capture` / `Wave` map to and from rows without importing Drizzle schemas
  (non-negotiable 1 / gotcha #3).

## Acceptance criteria
- [ ] `(integration)` the migration creates `capture` with a unique constraint on the file sha256,
      and `wave` cascading on capture delete
- [ ] `(integration)` loading the same file twice leaves one `capture` row
- [ ] `(integration)` loading a fixture capture writes one `capture` row and one `wave` row per
      `log` frame, with `started_at` / `ended_at` bounding each wave
- [ ] `(unit)` a v1.2.0 fixture containing `effect` / `projectile` / `hit` / `death` frames parses
      without error, as does a v1.3.0 fixture without them
- [ ] `(unit)` an unknown frame type and a truncated trailing line are skipped, not fatal
- [ ] `(unit)` a `log` frame with `boss: " (BOSS)"` on wave 10 of 10 segments as `is_boss = true`;
      the same wave number without it does not
- [ ] `(unit)` the local-disk `CaptureStorage` resolves its root from the `config` module — no
      `process.env` at the call site — and stores under the file's sha256
- [ ] `(unit)` the `Capture` / `Wave` domain objects and their mappers import nothing from
      `config/database/schemas/` (gotcha #3)

## References
- `tools/socket-capture/internals.md` — wire format, sharded socket path (`/rt2-9/…`), plain msgpack.
- Userscript v1.3.0 `fxDrop = ['effect','projectile','hit','death']` — a denylist, so an unknown new
  subtype survives and shows up in `stats.byFx`.
- Observed rates: 33,768 combatlog entries / 123 min; 511 waves; ~14 s per wave.
- `docs/architecture-api.md` — the CLI entry-point layer, repository vs DAO.
- `docs/gotchas.md` #3 (domain ≠ schema), env vars through `config` only.
- `.claude/skills/api-test/references/integration.md` — harness usage, `truncateAll` between tests.

## Implement with
`/api-feature`, tests via `/api-test`
