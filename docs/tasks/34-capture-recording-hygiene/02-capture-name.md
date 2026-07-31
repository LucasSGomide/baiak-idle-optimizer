# 02 — Capture name: column, record-time, rename

**Roadmap:** [34](../../roadmap/34-capture-recording-hygiene.md) · **Scope:** back-end · **Depends on:** —

## Context
- Captures are identified by id and hunt name only. Two Draken runs ten minutes apart are
  indistinguishable in any listing — exactly the case a controlled experiment creates. Captures 5
  and 6 are 34 waves each with 5,541 `dealt` events between them, structurally a perfect pair, and
  only the operator's memory says which one carried the respec.
- A name has to be settable at record time, because that is the moment the operator knows what the
  run is for. It also has to be editable afterwards, because the run's meaning is often clear only
  once the numbers are in.
- **A name is a label, never an identity.** Nothing groups, dedupes or joins on it. The natural key
  stays `file_sha256`; two captures may carry the same name, and no unique constraint is added.
- The producer side is the userscript panel, not `packages/web` — roadmap 19's recorder control is
  the floating widget the userscript mounts on the game page. It ships here, with the endpoint that
  accepts the field, rather than in the captures-screen task.

## Technical details
- **Database** — a nullable `name` text column on `capture`, plus its migration. Existing rows read
  null; nothing backfills. No unique constraint and no index — nothing queries by it.
- **Back-end** — an optional `name` on `StartRecordingDto`, carried on `RecordingWindowType` through
  the open window and handed to `LoadCaptureUseCase` when `close()` loads the file. The window is
  in-memory state, so this is a field on the existing slot, not new storage.
- **Back-end** — the name reaches the row through the `Capture` aggregate, like every other capture
  field. The repository maps it; the domain object never imports the Drizzle schema (gotcha #3).
- **Back-end** — a rename endpoint on `capture.controller.ts`, taking the capture id and a new name.
  An unknown id is a `NotFoundException` from `@nestjs/common` — no custom error type
  (non-negotiable 5). Clearing a name back to null is allowed.
- **Back-end** — `name` is exposed on the capture list and report read models, so a listing can show
  it.
- **Userscript** — a text input in the recorder panel beside the minutes field, sent as `name` on
  the record request. Empty means the field is omitted, not sent as an empty string.
- **Dependencies** — `make codegen` after the DTO changes; `packages/api/openapi.json` and
  `packages/web/src/api/generated` are both committed and CI fails if they are stale.

## Acceptance criteria
- [x] `(integration)` the migration adds a nullable `name` to `capture` and existing rows read null
- [x] `(integration)` starting a recording with a name and closing the window stores that name on
      the loaded capture
- [x] `(integration)` starting a recording without a name stores null rather than an empty string
- [x] `(integration)` two captures may carry the same name — no unique constraint rejects the second
- [x] `(integration)` the rename endpoint sets the name on an existing capture and the list read
      model returns it
- [x] `(integration)` the rename endpoint clears the name to null when given an empty value
- [x] `(integration)` renaming an unknown capture id responds 404
- [x] `(unit)` the userscript's record request carries the panel's name field, and omits `name`
      entirely when the field is blank

## References
- `packages/api/src/config/database/schemas/capture.schema.ts:32-65` — the `capture` table and its
  `file_sha256` natural key, which stays the identity.
- `packages/api/src/application/port/recording-window.port.ts` — `RecordingWindowType`, the
  in-memory slot the name rides on between start and close.
- `packages/api/src/entry-point/http/dto/start-recording.dto.ts` — where the optional field goes.
- `packages/api/src/entry-point/http/controller/capture.controller.ts` — where the rename route goes.
- `packages/api/src/domain/aggregate/capture.aggregate.ts` — the aggregate the name travels on.
- `tools/socket-capture/baiak-socket-capture.user.js:485,658` — `startRecording()` and the panel's
  control row, next to the existing minutes input.
- `tools/socket-capture/selftest.mjs` — the Node self-test the userscript assertion belongs in.
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas.
- `docs/gotchas.md` #2 — any newly exposed enum needs an explicit shared `enumName`. (None expected
  here; check before adding one.)
- `docs/architecture-api.md`, Write path — DTO, aggregate, repository.

## Implement with
`/api-feature`
