# 01 — Ports and adapters rename

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** back-end · **Depends on:** —

## Context
- `.client.ts` and `.storage.ts` are retired suffixes. An outbound API and blob storage are ports
  like any other, and two special-case suffixes for one file each is not a category.
- Paths and tokens have to settle before task 08 asserts the port/adapter pairing.

## Technical details
- **Back-end** — move and rename four files plus their mocks and tests:
  `application/client/baiak-game.client.ts` → `application/port/baiak-game.port.ts`;
  `infrastructure/client/baiak-game.http.client.ts` → `infrastructure/adapter/baiak-game.http.adapter.ts`;
  `application/storage/capture.storage.ts` → `application/port/capture.port.ts`;
  `infrastructure/storage/capture.local.storage.ts` → `infrastructure/adapter/capture.local.adapter.ts`.
  The `application/client/`, `application/storage/`, `infrastructure/client/` and
  `infrastructure/storage/` directories are left empty and deleted.
- **Back-end** — class names follow the file: `BaiakGameHttpClient` → `BaiakGameHttpAdapter`,
  `LocalCaptureStorage` → `LocalCaptureAdapter`. Interfaces follow too: `CaptureStorage` →
  `CapturePort`, `BaiakGameClient` → `BaiakGamePort`.
- **Back-end** — **the Symbol tokens rename** (decided, not optional): `BAIAK_GAME_CLIENT` →
  `BAIAK_GAME_PORT` at `application/client/baiak-game.client.ts:9`, `CAPTURE_STORAGE` →
  `CAPTURE_PORT` at `application/storage/capture.storage.ts:1`. The `Symbol('…')` description
  string renames with the constant so a DI error names the right thing.
- **Back-end** — DI registrations update in the same commit: `config/modules/character.module.ts:5,20`
  and `config/modules/capture.module.ts:8,26`. Repositories and DAOs are **exempt** from the
  port/adapter convention and are not touched by this task.
- **Back-end** — `.oxlintrc.json` layer rules reference `application/client` and
  `application/storage` by path where they encode the dependency rule; `application/port` and
  `infrastructure/adapter` replace them with the same permissions.
- **Back-end** — no behaviour change. Every existing test keeps its assertions and moves with its
  subject; only names and paths change.
- **Back-end** — `CAPTURE_STORAGE_ROOT` in `config/environment.config.ts` is an **environment
  variable, not a DI token**, and keeps its name. Renaming it would be a deployment change.
- **Database** — none.

## Acceptance criteria
- [x] `(unit)` `capture.local.adapter.test.ts` proves the adapter stores and streams back a capture
      file through the `CapturePort` interface, with the assertions the old
      `capture.local.storage.test.ts` made. *(Written as `(integration)`; corrected — this adapter
      touches the filesystem under `tmpdir`, not Postgres, so the testcontainers tier would be
      wrong for it.)*
- [x] `(integration)` `baiak-game.http.adapter` resolves from the Nest container under the
      `BAIAK_GAME_PORT` token — proving the renamed token is registered, not just declared
- [x] `(unit)` a use case injecting `CAPTURE_PORT` builds through `Test.createTestingModule` with
      the mock factory bound to the renamed token
- [x] `(manual)` no file under `packages/api/src` matches `*.client.ts` or `*.storage.ts`, and
      `application/client`, `application/storage`, `infrastructure/client`, `infrastructure/storage`
      no longer exist
- [x] `(manual)` `grep -r "CAPTURE_STORAGE\|BAIAK_GAME_CLIENT" packages/api/src` returns nothing
- [x] `(manual)` `make check` is green, including the API integration tier

## References
- `docs/naming.md` — the ports-and-adapters rule and the deliberate repository/DAO exemption; the
  retired-suffix table names `.client.ts` and `.storage.ts`.
- `docs/architecture-api.md` — `application/port/` and `infrastructure/adapter/` in the layout.
- `ARCHITECTURE-HANDOVER.md` §2 — the file-by-file rename table, and open question 1, which this
  task answers: tokens rename.
- `packages/api/.oxlintrc.json` — layer rules keyed by path; a violation names its gotcha and is
  fixed by moving code, never by an override.
- `docs/gotchas.md` #3 — domain objects never import Drizzle schemas; the adapters' mapping stays
  as it is.

## Implement with
`/api-feature`
