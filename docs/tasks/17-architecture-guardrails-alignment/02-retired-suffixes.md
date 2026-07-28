# 02 — Retired suffixes: reader, loader, fixture, service

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** back-end · **Depends on:** —

## Context
- Four files carry suffixes the closed list no longer has. Each was folded into an existing concept
  rather than deleted outright.
- These are independent of the port/adapter move and of each other; they share a task because each
  alone is a few lines.

## Technical details
- **Back-end** — `application/write/capture-frame.reader.ts` → `capture-frame.mapper.ts`. Parsing a
  wire format into domain objects **is** mapping. Class and tests rename with it.
- **Back-end** — `config/database/seeders/reference-source.loader.ts` is deleted and its reads
  inlined into the seeders that use it. It exists only to hide `readFileSync`; only seeders read
  committed data files, so the indirection has one caller-shape and no second use.
- **Back-end** — `application/read/report-parity.fixture.json` → a typed `report-parity.mock.ts`
  beside its test. It is large; the point is that it becomes typechecked and reviewable rather than
  an opaque committed blob. The expected values do not change — this is a format move, and a
  changed number here means the conversion is wrong.
- **Back-end** — `application/write/snapshot-linking.service.ts` folds into the use case that calls
  it, with its tests. It computes for a single aggregate, so it is not a domain service under the
  new definition. **Check first whether more than one use case calls it** — if two do, that is a
  real finding: stop and raise it rather than duplicating the code.
- **Back-end** — `tsconfig.build.json` excludes `*.test.ts` and `*.mock.ts`; the new
  `report-parity.mock.ts` is therefore excluded from the build but covered by `make api-typecheck`.
  That is the intended split, not a gap.
- **Database** — none.

## Acceptance criteria
- [ ] `(unit)` `capture-frame.mapper.ts` maps a raw frame to domain objects with the assertions the
      reader's tests made, and imports no Drizzle schema
- [ ] `(integration)` the reference seeders still produce identical rows with the loader inlined —
      same natural keys, same counts
- [ ] `(unit)` the report-parity test passes against the typed `report-parity.mock.ts` with the
      numbers unchanged from the retired `.fixture.json`
- [ ] `(unit)` the snapshot-linking behaviour is asserted through the use case that absorbed it,
      with the service's own cases preserved
- [ ] `(manual)` no file under `packages/api/src` matches `*.reader.ts`, `*.loader.ts`,
      `*.fixture.json`, and `snapshot-linking.service.ts` is gone
- [ ] `(manual)` `make check` is green, including `make api-typecheck` over the new `.mock.ts`

## References
- `docs/naming.md` — the retired-suffix table: `.reader.ts` → `.mapper.ts`, `.loader.ts` inlined
  into `.seeder.ts`, `.fixture.json` → typed `.mock.ts`.
- `docs/architecture-api.md` — the narrow charter of `.service.ts`: two-aggregate orchestration
  only, which is why `snapshot-linking` does not qualify.
- `ARCHITECTURE-HANDOVER.md` §3 — the deletions and absorptions, including the "check for a second
  caller" caveat on the service.
- `docs/gotchas.md` #3 — the mapper keeps domain objects free of Drizzle imports.

## Implement with
`/api-feature`
