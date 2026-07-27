# 04 — Snapshot linking and heterogeneity flagging

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** back-end · **Depends on:** 01

## Context
- Without the server multipliers and the character state that was live, cross-time comparison is
  unsound. This slice populates the three snapshot FKs task 01 left nullable and settles the
  blocker: a capture whose start and end builds disagree is **flagged, never split**.

## Technical details
- **Database** — populate `capture.game_snapshot_id`, `start_snapshot_id`, `end_snapshot_id`, plus
  `is_heterogeneous` and a reason column naming what changed (`levelup` / `imbuement_expiry` /
  `build_change`) and the timestamp it changed at.
- **Back-end** — decision: **flag, do not split.** A heterogeneous capture stays one row; the
  changing event's timestamp is recorded so a query can exclude or window it. Splitting was
  rejected — it fractures wave boundaries that straddle the event for no analytical gain.
- **Back-end** — start and end snapshots are the character snapshots nearest the capture's
  `started_at` / `ended_at`; the `game_snapshot` is the one covering the capture's window,
  recording the server multipliers and events active at capture time.
- **Back-end** — heterogeneity detection compares the start and end snapshots' `build_hash`, and
  additionally flags a capture containing any `levelup_event`. Imbuement expiry shows as a
  `build_hash` change, since `ms_remaining` is outside the hash but the imbuement's disappearance
  is not.
- **Back-end** — a capture with no snapshot on one side loads with the FK null and a warning logged
  through `new Logger(X.name)` with structured context (non-negotiable 6); it is not a load failure.
- **Back-end** — a use case never imports another use case (non-negotiable 2 / gotcha #4): linking
  is a service the load use case calls, not a call into `character:snapshot`.

## Acceptance criteria
- [ ] `(integration)` the migration adds `is_heterogeneous`, the reason and the change timestamp,
      and the three snapshot FKs are enforced against `character_snapshot` / `game_snapshot`
- [ ] `(integration)` loading a capture links the character snapshots nearest its `started_at` and
      `ended_at`, and the `game_snapshot` covering its window
- [ ] `(integration)` a capture whose start and end snapshots share a `build_hash` loads with
      `is_heterogeneous = false`
- [ ] `(integration)` a capture whose snapshots' `build_hash` differ loads as one row with
      `is_heterogeneous = true` and the reason recorded — no second capture row
- [ ] `(integration)` a capture containing a `levelup_event` is flagged with reason `levelup` and
      the levelup timestamp
- [ ] `(integration)` a capture with no snapshot before `started_at` loads with a null
      `start_snapshot_id` and does not fail
- [ ] `(unit)` the linking service imports no other use case (gotcha #4)

## References
- Mid-capture state changes are real: 8 `levelup` frames in one 123-minute capture, and imbuements
  can expire mid-run. Start and end snapshots detect both.
- `build_hash` semantics and the `ms_remaining` exclusion — `docs/roadmap/03-character-snapshots.md`
  and `config/database/schemas/character.schema.ts`.
- `measurements/README.md` — fixed 15-minute window starting at the first combat frame, naming rules.
- `docs/gotchas.md` #4 (no use case imports a use case).
- `docs/architecture-api.md` — use cases, services, transaction boundary.

## Implement with
`/api-feature`, tests via `/api-test`
