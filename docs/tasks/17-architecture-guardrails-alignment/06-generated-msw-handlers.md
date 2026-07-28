# 06 — Generated MSW handlers and one render setup

**Roadmap:** [17](../../roadmap/17-architecture-guardrails-alignment.md) · **Scope:** front-end · **Depends on:** —

## Context
- Hand-written MSW handlers drift from the contract silently. Orval emits them from the same spec as
  the client, so they cannot.
- `.harness.tsx` is retired on the web side too; bootstrap lives in two fixed-name files.

## Technical details
- **Front-end** — turn on Orval's MSW output in the Orval config so `make web-codegen` emits the
  handlers into `src/api/generated` alongside the client. Both stay committed and both are covered
  by the existing CI drift check.
- **Front-end** — delete `features/character/mocks/character.msw.mock.ts` and
  `features/capture/mocks/capture.msw.mock.ts`. The `.msw.mock.ts` suffix is retired and no
  hand-written handler replaces them.
- **Front-end** — `vitest.setup.ts` keeps the shared `setupServer` wiring and now registers the
  generated handlers.
- **Front-end** — a test needing a specific payload overrides with `server.use(...)` plus a typed
  factory from its feature's `mocks/` — that is what `.mock.ts` is still for. Every integration test
  that relied on the old handler shapes is repointed this way.
- **Front-end** — `features/capture/mocks/capture-route.harness.tsx` becomes
  `src/test/render.setup.tsx`, the one render-with-providers helper, and every importer updates.
- **Front-end** — add the state-library check: no Zustand, Redux or Jotai in
  `packages/web/package.json`. oxlint has no `no-restricted-syntax`, so this is a grep in a `lint:*`
  script like the `import.meta.env` check — same gate, less elegance.
- **Front-end** — no API or contract change here, so `make codegen` output changes only by gaining
  the handler files.
- **Back-end** — none.

## As built

- Orval's mock output needed two settings beyond turning it on, both of which would otherwise have
  bitten every test: `delay: false` (the generated handlers default to a **1 second** delay per
  request) and `override.mock.numberMin/Max` + `stringMin/Max`. Without bounds Orval emits
  `faker.number.float({ min: undefined, … })`, which the package's `exactOptionalPropertyTypes`
  rejects — the generated file would not have compiled. No compiler setting was relaxed.
- `@faker-js/faker` is a new devDependency: the generated handlers import it.
- **Generated handlers only ever produce a 200.** Error and not-found paths therefore stay
  hand-written, now in each feature's `.mock.ts` rather than a `.msw.mock.ts`:
  `capturesErrorHandler`, `captureReportNotFoundHandler`, `captureReportByIdHandler` (which answers
  per id and 404s otherwise) and `charactersErrorHandler`. Every 200 path goes through the
  generated handler.
- `capture-route.harness.tsx` split rather than moved wholesale: the route tree is feature
  knowledge and needs no JSX, so it is `mocks/capture-route.mock.ts`, while the JSX render helpers
  (`renderWithQuery`, `renderRouteTree`) are the shared `src/test/render.setup.tsx`. A shared
  bootstrap file importing one feature's pages would have been worse than the harness it replaced.

## Acceptance criteria
- [x] `(integration)` the four capture and character integration tests (30 cases) pass against the
      generated handlers, overriding responses via `server.use(...)`
- [x] `(integration)` both features are repointed — no feature still owns a hand-written 200 path
- [x] `(unit)` `render.setup.tsx` renders with Query and with Query + Router, covering what
      `capture-route.harness.tsx` did — exercised by every integration test that mounts a route
- [x] `(manual)` no file under `packages/web/src` matches `*.msw.mock.ts` or `*.harness.tsx`
- [x] `(manual)` `make codegen` leaves the tree clean — the drift check passes with the handlers
      committed
- [x] `(manual)` `lint:state` fails when `zustand` is added to `package.json` and passes when it is
      removed — both directions checked
- [x] `(manual)` `make check` is green

## References
- `docs/architecture-web.md` — "MSW handlers are generated, not written", the two fixed bootstrap
  filenames, and the state ordering that the lint check enforces.
- `docs/naming.md` — retired suffixes `.msw.mock.ts` and `.harness.tsx`; the closed web suffix list.
- `packages/web/.oxlintrc.json` — `api/generated` is imported only from `src/api`, feature hooks and
  pages; the generated handlers are test-side and this rule still applies to source.
- Orval MSW generation: https://orval.dev/guides/msw
- `docs/gotchas.md` #6 — env vars via `src/config`, `VITE_`-prefixed; the same grep-not-lint pattern
  the state check copies.

## Implement with
`/web-feature`
