# 03 — `capture:reload <id>`, rebuilding the derived rows

**Roadmap:** [50](../../roadmap/50-load-wave-less-boss-captures.md) · **Scope:** back-end · **Depends on:** 02

## Context
- Tasks 01 and 02 fix the loader, but captures 68–71 are already in the database with their combat
  discarded. Nothing today can re-derive a loaded capture from its file.
- They are not recoverable by re-loading the folder. CLAUDE.md is explicit: there is no re-load
  command, capture names are supplied at load time and never stored in the file, and `.captures/`
  still holds files whose capture was deleted — so a bulk re-load resurrects them. A per-capture,
  name-preserving re-load is the only safe shape.
- The irreplaceable half of a capture row is its identity and its snapshot links. Losing a snapshot
  link to fix an event count would be a bad trade, so re-load replaces derived rows only.

## Technical details
- **Back-end** — `capture:reload <id>`, re-parsing `capture.file_path` and replacing only the
  derived rows. It **must** keep the capture's `id`, `name`, `start_snapshot_id` and
  `end_snapshot_id` — those are the irreplaceable half (CLAUDE.md).
- **Back-end** — re-load takes one capture id and never a folder. The "bulk re-load resurrects
  deleted captures" trap is the reason, and it is a rule about the command's shape, not a warning in
  its help text: there is no flag, no glob and no `--all`.
- **Back-end** — re-loading changes `capture_stat` and `wave_stat`, which are materialized at
  ingest. Those rollups exist so no report re-aggregates `combat_event`; a re-load has to rebuild
  them in the same transaction as the events, or the report and the events disagree, which is the
  one thing that table pair exists to prevent.
- **Back-end** — a re-load re-runs inference, so a capture loaded as a `hunt` before task 01 becomes
  a `boss_run` and drops its wrongly-attached hunt. That is the intended effect on 68–71.
- **Back-end** — the file may be missing from `.captures/`; fail loudly with a `NotFoundException`
  and leave every row untouched rather than half-clearing the capture (non-negotiable 5).
- **Back-end** — no `console.*`; construct `new Logger(X.name)` and pass counts as a structured
  object (non-negotiable 6).

## Acceptance criteria
- [x] `(integration)` re-loading a capture leaves its `id`, `name`, `start_snapshot_id` and
      `end_snapshot_id` byte-identical
- [x] `(integration)` re-loading replaces `combat_event`, `attack_tick` and `wave` rows rather than
      appending — the counts after two consecutive re-loads are equal
- [x] `(integration)` `capture_stat` and `wave_stat` after a re-load equal a fresh aggregation of the
      re-loaded `combat_event` rows
- [x] `(integration)` re-loading a capture stored as `hunt` whose file has no wave announcements
      flips it to `boss_run` and nulls its `hunt_id`
- [x] `(integration)` a missing `file_path` raises `NotFoundException` and leaves every derived row
      of that capture unchanged
- [x] `(unit)` the command rejects a folder path, a glob or a second id before touching any row —
      there is no all-captures form to invoke

## References
- `CLAUDE.md`, *The local database holds irreplaceable data* — why `.captures/` is not a backup and
  why re-load is per-capture.
- `packages/api/src/config/database/schemas/capture.schema.ts` — `capture_stat` doc comment, and
  `wave_stat`; both materialized at ingest.
- `packages/api/src/application/write/capture-frame.mapper.ts` — the parse path re-load reuses.
- Non-negotiables 5 (built-in Nest exceptions), 6 (`Logger`, no `console.*`) and 7 (repositories
  speak domain objects; `save()` is an upsert).
- [docs/architecture-api.md](../../architecture-api.md), [docs/naming.md](../../naming.md).

## Implement with
`/api-feature`
