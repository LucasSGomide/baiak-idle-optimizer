# 05 — Snapshot read endpoint

**Roadmap:** [03](../../roadmap/03-character-snapshots.md) · **Scope:** back-end · **Depends on:** 02

## Context
- The front-end panel (task 06) and every later planner read character state from our own API,
  never from the game. This slice exposes stored snapshots over HTTP — strictly read-only, serving
  what the CLI captured.

## Technical details
- **Back-end** — `GET /characters`: every character with its **latest** snapshot — level,
  `captured_at`, skills, talent ranks, equipment with tier/attrs/imbuements, and the
  `snapshot_stat` vector with `source` per row.
- **Back-end** — a character with no snapshot yet is still listed, with a null snapshot.
- **Back-end** — serves only stored rows; it never calls the game API and never exposes
  `BAIAK_TOKEN` — the token is server-side config only (roadmap blocker, restated on purpose).
- **Back-end** — DTOs map from domain objects; controller and DTOs import no Drizzle schema
  (gotcha #3). Any exposed enum carries an explicit `enumName` (gotcha #2).
- **Back-end** — read path is a query/DAO, not the task-02 repository, per the architecture doc's
  read/write split.

## Acceptance criteria
- [ ] `(integration)` `GET /characters` returns each character with its latest snapshot's level,
      talent ranks and equipment
- [ ] `(integration)` the response includes the stat vector with a `source` on every entry
- [ ] `(integration)` a character with two snapshots returns only the most recent one
- [ ] `(integration)` a character with no snapshots is listed with a null snapshot
- [ ] `(integration)` the response nowhere contains the configured token value
- [ ] `(unit)` the response DTO maps from the domain read model without importing
      `config/database/schemas/` (gotcha #3)

## References
- `docs/architecture-api.md` — controllers, DTOs, read/write split.
- `docs/gotchas.md` #2 (`enumName`), #3 (domain ≠ schema).
- `packages/api/src/config/database/schemas/character.schema.ts` — the tables being read.

## Implement with
`/api-feature`, tests via `/api-test`
