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
- **Back-end** — `config/database/seeders/reference-source.loader.ts` is retired. **Inlining it was
  not possible as specified** — see the correction below.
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

## Correction — the loader was split, not inlined

The premise ("it exists only to hide `readFileSync`") did not survive contact: of its 188 lines,
~150 are `Source*` interfaces describing the external bundle format, and `loadReferenceSources()`
has **eight call sites** — `seed-reference.cli.ts`, the integration setup, and six seeder
integration tests. Inlining would have copied `readFileSync` eight times.

Retiring `.loader.ts` was still done, using only suffixes on the closed list:

- `reference-source.type.ts` — the `Source*` / `ReferenceSources` interfaces. naming.md gives
  `.type.ts` to "a standalone type shared by more than one file — an external wire format", which
  is exactly what these are. 15 of the 19 importers wanted only these.
- `reference-source.util.ts` — `loadReferenceSources()` and its path constants. A pure helper
  module, which is what `.util.ts` is for.

No suffix was invented and none was resurrected. If the intent was that the *reader* disappear
entirely, that is a different change and needs the eight call sites addressed first.

## Acceptance criteria
- [x] `(unit)` `capture-frame.mapper.ts` maps a raw frame to domain objects with the assertions the
      reader's tests made, and imports no Drizzle schema
- [x] `(integration)` the reference seeders still produce identical rows after the loader split —
      same natural keys, same counts *(criterion said "inlined"; see the correction above)*
- [x] `(integration)` the report-parity spec passes against the typed `report-parity.mock.ts` with
      the numbers unchanged from the retired `.fixture.json` *(written as `(unit)`; the parity spec
      is the integration one that loads both committed captures)*
- [x] `(unit)` the snapshot-linking behaviour is asserted through the use case that absorbed it,
      with all eight of the service's own cases preserved
- [x] `(manual)` no file under `packages/api/src` matches `*.reader.ts`, `*.loader.ts`,
      `*.fixture.json`, and `snapshot-linking.service.ts` is gone
- [x] `(manual)` `make check` is green, including `make api-typecheck` over the new `.mock.ts`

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
