# 03 — `character:snapshot` CLI command

**Roadmap:** [03](../../roadmap/03-character-snapshots.md) · **Scope:** back-end · **Depends on:** 01, 02

## Context
- Wires the client (task 01) to the persistence (task 02) behind one use case, exposed as a CLI
  command. Doc 04 later invokes the same use case automatically at capture start and end, so the
  command must be a thin shell over it.

## Technical details
- **Back-end** — CLI command `character:snapshot`, same command pattern as `db:seed:reference`.
- **Back-end** — one use case: fetch `characters.list`, upsert each `character` by `game_id`
  (name/vocation refreshed), persist a snapshot per character through the task-02 repository —
  dedupe by `build_hash` happens there, not here.
- **Back-end** — each snapshot links to the current `game_snapshot` row (latest), so it is judged
  against the server state live when taken.
- **Back-end** — `captured_at` is the fetch time; `skills` and `volatile` jsonb come straight from
  the parsed response.
- **Back-end** — the use case imports no other use case (non-negotiable 2); doc 04 will call this
  use case, not this command.
- **Back-end** — output through `new Logger`, structured: characters seen, snapshots inserted vs
  deduped (non-negotiable 6).

## Acceptance criteria
- [x] `(integration)` running the use case against a stubbed client response creates the
      `character` row and a full snapshot with talent, equipment and imbuement children
- [x] `(integration)` a second run with a renamed but otherwise unchanged character refreshes the
      character's name and adds no snapshot row
- [x] `(integration)` a run after a gear change inserts a new snapshot linked to the latest
      `game_snapshot`
- [x] `(unit)` the command delegates to the use case and imports no repository or client directly
- [x] `(unit)` the use case imports no other use case (gotcha #4)

## References
- `packages/api` — the `db:seed:reference` command, as the CLI wiring precedent.
- `docs/gotchas.md` #4 (use case isolation).
- `docs/architecture-api.md` — use cases, commands.
- `docs/roadmap/04-capture-ingestion.md` — the future automatic invoker (context only).

## Implement with
`/api-feature`, tests via `/api-test`
