# 04 — find\* and nullable audit across repositories and DAOs

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** back-end · **Depends on:** —

## Context
- Lookups are `find*` and always nullable, and absence is `undefined`, not `null`. Whether a missing
  row is a 404 is the caller's decision, and the method name has to say so.
- Mixed `get*` / `find*` and mixed `| null` / `| undefined` are both present today.

## Technical details
- **Back-end** — the known rename: `CaptureReportDao.getReport(captureId)` → `findReport(captureId)`
  returning `CaptureReportReadModel | undefined`. Interface at
  `application/dao/capture-report.dao.ts:71`, implementation at
  `infrastructure/dao/capture-report.drizzle.dao.ts:62`.
- **Back-end** — audit **every** repository and DAO in the same pass, not just the known one.
  `infrastructure/dao/character.drizzle.dao.ts:122` (`latestSnapshot`, `| null`) and
  `infrastructure/repository/capture.drizzle.repository.ts:574` (`Promise<number | null>`) are the
  other current hits; private helpers count.
- **Back-end** — callers update with the signatures. A `=== null` check becomes `=== undefined`;
  `?? null` at a boundary becomes `?? undefined`. `exactOptionalPropertyTypes` is on, so a mock
  cannot pass `{ foo: undefined }` for `foo?: T` — omit the key.
- **Back-end** — where a caller turned a `null` into a 404, it keeps doing exactly that. This task
  changes signatures and names, **not** which requests 404.
- **Back-end** — `list*` is the name for a collection that is legitimately empty; a finder returning
  an array does not become `find*` just because it reads.
- **Back-end** — the architecture test that asserts this rule is task 08's, not this one's. This
  task makes the tree satisfy the rule.
- **Database** — none.

## Acceptance criteria
- [ ] `(integration)` `findReport` returns `undefined` — not `null` — for a capture id with no
      report rows
- [ ] `(integration)` `findReport` returns the same read model as before for a seeded capture,
      proving the rename carried no behaviour
- [ ] `(integration)` the controller over `findReport` still responds 404 for a missing capture and
      200 with the unchanged payload for a present one
- [ ] `(unit)` a use case handles the `undefined` return where it previously handled `null`, with
      its existing branch assertions intact
- [ ] `(manual)` no method on any `*.dao.ts` or `*.repository.ts` starts with `get`, and none
      returns `| null`
- [ ] `(manual)` `make check` is green, including `make api-typecheck`

## References
- `docs/naming.md` — "Lookup methods are always `find*` and always nullable", and `list*` for
  collections.
- `docs/architecture-api.md` — the repository/DAO standard; DAOs may take surrogate ids as inputs,
  which is why `findReport(captureId)` stays shaped as it is.
- `ARCHITECTURE-HANDOVER.md` §4 — the known rename and the instruction to audit at the same time.
- `packages/api/tsconfig.json` — `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess` shape
  how the mocks are written.

## Implement with
`/api-feature`
