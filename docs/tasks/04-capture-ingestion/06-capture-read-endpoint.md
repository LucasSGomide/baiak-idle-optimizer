# 06 — `GET /captures` read endpoint

**Roadmap:** [04](../../roadmap/04-capture-ingestion.md) · **Scope:** back-end · **Depends on:** 01, 04

## Context
- Tasks 01–04 shipped the whole write path, but the API exposes only `/characters`. Task 05 is a
  front-end task that must not invent a controller, so the read slice it needs is written up here
  instead. Every column is already populated — this is plumbing, not design.
- Scope is deliberately the list only: which captures exist, what they cover, and which ones are
  unsafe to compare. No wave, event or per-character detail — those belong to later roadmap items.

## Technical details
- **Back-end** — `application/dao/capture.dao.ts`: a `CAPTURE_DAO` token and a `CaptureDao` with
  `listCaptures(): Promise<CaptureListItemReadModel[]>`. Read model carries `id`, `huntName`
  (nullable — `capture.hunt_id` is nullable), `startedAt`, `endedAt` (nullable — an unclosed
  capture is valid), `isHeterogeneous`, `heterogeneityReason`, `heterogeneousAt` and
  `partyLevelRange`.
- **Back-end** — `partyLevelRange` is `{ min, max } | null`. It is the min/max `level` across the
  party's **start-bracket snapshots**: for each character in `capture_member`, the latest
  `character_snapshot` with `captured_at <= capture.started_at`. Null when no member has one.
  - This is decided, not incidental. `capture.start_snapshot_id` is a **single** FK and
    `SnapshotLinkingService.tightestStart()` picks whichever party member snapshotted most
    recently — an arbitrary character, not party state. Rendering "the linked start snapshot's
    build" as a row's character state would show a name chosen by recency. A level range over the
    roster is honest about the capture being party-wide and needs no arbitrary pick.
  - `start_snapshot_id` stays on the row and stays unused by this endpoint. It is the anchor for
    the later per-capture detail screen, not for the list.
- **Back-end** — `application/read/list-captures.use-case.ts`: a query use case over the DAO. Read
  path — no aggregate loading, no repository (`docs/architecture-api.md`).
- **Back-end** — `infrastructure/dao/capture.drizzle.dao.ts`: the Drizzle implementation, ordered
  `started_at` descending. The level range is one query, not N+1 — a lateral join or a grouped
  subquery over `capture_member` × `character_snapshot`, never a per-capture round trip.
- **Back-end** — move `HeterogeneityReason` out of `application/write/snapshot-linking.service.ts`
  into `domain/value-object/heterogeneity-reason.enum.ts`, matching the other exposed enums, and
  import it from there in the service. A DAO read model importing an enum from a write service is
  the wrong direction; the values do not change.
- **Back-end** — `entry-point/http/dto/capture-response.dto.ts` + `capture.controller.ts`, with
  `ApiHeterogeneityReasonProperty` added to `decorator/api-enums.decorator.ts` carrying `enumName:
  'HeterogeneityReason'` (non-negotiable 3 / gotcha #2). Then `make codegen` — both
  `packages/api/openapi.json` and `packages/web/src/api/generated` are committed and CI fails if
  they are stale.
- **Back-end** — register the DAO provider and the controller in `config/modules/capture.module.ts`
  the way `character.module.ts` wires `CHARACTER_DAO`.
- **Back-end** — `imbuement_expiry` is a declared enum value the linking service never emits today
  (it only produces `levelup` and `build_change`). The DTO exposes all three regardless; do not
  narrow the enum to what is currently reachable.

## Acceptance criteria
- [x] `(integration)` `GET /captures` returns one row per capture, newest `started_at` first,
      with hunt name, `started_at` and `ended_at`
- [x] `(integration)` a capture with a null `hunt_id` and a null `ended_at` serialises with nulls
      and does not fail
- [x] `(integration)` a flagged capture returns `is_heterogeneous = true` with its reason and
      `heterogeneous_at`; a homogeneous one returns the flag false and both fields null
- [x] `(integration)` `partyLevelRange` is the min/max level over the party's start-bracket
      snapshots, and is null when no member has a snapshot before `started_at`
- [x] `(integration)` the level range is produced without a per-capture query — asserted by
      loading several captures in one request
- [x] `(unit)` the use case delegates to the DAO and imports no other use case (gotcha #4)
- [x] `(manual)` `make codegen` is clean and the generated `packages/web/src/api/generated/captures`
      client is committed, with a shared `HeterogeneityReason` type — no per-usage duplicate
      (gotcha #2)

## References
- `packages/api/src/entry-point/http/controller/character.controller.ts` and
  `application/read/list-characters.use-case.ts` — the read slice to copy, layer for layer.
- `packages/api/src/infrastructure/dao/character.drizzle.dao.ts` — Drizzle DAO conventions.
- `packages/api/src/config/database/schemas/capture.schema.ts` — every column this reads.
- `packages/api/src/application/write/snapshot-linking.service.ts` — what fills them, and the enum
  being relocated.
- `docs/gotchas.md` #2 (`enumName`), #4 (no use case imports a use case).
- `docs/architecture-api.md` — read/write split, DAO vs repository.

## Implement with
`/api-feature`, tests via `/api-test`
