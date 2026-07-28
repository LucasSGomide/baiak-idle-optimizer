# 17 — Architecture guardrails alignment

**Depends on:** — · **Status:** not-started · **Estimate:** 7

## Context
- The standards were tightened in one pass on 2026-07-28: closed suffix list, ports/adapters,
  `find*`-and-nullable lookups, per-request transactions, generated MSW handlers, and an explicit
  "the front-end is dumb" rule. `docs/architecture-api.md`, `docs/architecture-web.md`,
  `docs/naming.md` and the three skills already describe the target.
- The code does not. Every skill will now tell a contributor to do something the existing files do
  not do, so new and old code disagree until this lands. `ARCHITECTURE-HANDOVER.md` at the repo root
  is the full gap list; this item is the commitment to close it.
- Nothing here is a bug. It is drift between what the repo says and what it contains, which is the
  cheapest kind of debt to pay early and the most expensive to leave.

## Technical Details:
- **Back-end** — rename `.client.ts` / `.storage.ts` pairs to `.port.ts` + `.adapter.ts`, moving them
  into `application/port/` and `infrastructure/adapter/`. Four files plus their mocks, tests and DI
  registrations. Decide once whether Symbol tokens are renamed too.
- **Back-end** — `capture-frame.reader.ts` → `capture-frame.mapper.ts`;
  `seeders/reference-source.loader.ts` inlined into its seeders; `report-parity.fixture.json`
  converted to a typed `.mock.ts`; `snapshot-linking.service.ts` folded into its use case.
- **Back-end** — the three `*.harness.ts` files collapse into one `integration-test.setup.ts`. The
  lint opt-out glob in `.oxlintrc.json` currently keys on `.harness.ts` and must be rewritten in the
  same change, or every test file starts failing the layer rules.
- **Back-end** — audit every repository and DAO: `get*` becomes `find*`, `| null` becomes
  `| undefined`. `CaptureReportDao.getReport` is the known one.
- **Back-end** — **per-request transaction interceptor**: opens a Drizzle transaction, holds it in an
  `AsyncLocalStorage`, commits or rolls back when the handler settles; repositories and DAOs resolve
  the handle from the store. The CLI calls the same wrapper explicitly. This is the only item with
  runtime risk and needs its own integration test proving a mid-request throw rolls back every table
  the request touched.
- **Back-end** — extend `persistence-isolation.architecture.test.ts` to assert the port/adapter
  pairing and the nullable-`find*` rule, and add oxlint rules for the retired suffixes.
- **Front-end** — turn on Orval's MSW output, delete the hand-written `*.msw.mock.ts` files, and
  repoint every integration test at the generated handlers.
- **Front-end** — `capture-route.harness.tsx` becomes `src/test/render.setup.tsx`.
- **Front-end** — `capture-diff.util.ts` is rule-shaped and moves to the API as a field or endpoint;
  the util is deleted. This is the only part of the item that changes behaviour and the only part
  that needs a contract change plus a codegen run.
- **Front-end** — add the lint check that no state-management library is in `package.json`.
- **Database** — none, unless the capture-diff move introduces a stored derivation rather than a
  computed response.

### Technical References:
- `ARCHITECTURE-HANDOVER.md` — the file-by-file gap list and four open planning questions.
- `docs/naming.md` — the closed suffix list and the retired-suffix table.
- `docs/architecture-api.md` — canonical request flow, transaction section, domain object shape.
- `docs/architecture-web.md` — the dumb-front-end rule and the state ordering.
- `packages/api/.oxlintrc.json`, `packages/web/.oxlintrc.json` — where the new rules are encoded.
- Orval MSW generation: https://orval.dev/guides/msw
- `AsyncLocalStorage` transaction propagation is the standard Nest/Drizzle answer to request-scoped
  transactions without threading a `tx` argument: https://nodejs.org/api/async_context.html
