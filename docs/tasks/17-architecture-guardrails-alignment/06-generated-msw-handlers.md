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

## Acceptance criteria
- [ ] `(integration)` a capture integration test passes against the generated handlers with its
      existing assertions, overriding one response via `server.use(...)`
- [ ] `(integration)` a character integration test does the same, proving both features are
      repointed
- [ ] `(unit)` `render.setup.tsx` renders a component with Query and Router providers, covering what
      `capture-route.harness.tsx` did
- [ ] `(manual)` no file under `packages/web/src` matches `*.msw.mock.ts` or `*.harness.tsx`
- [ ] `(manual)` `make codegen` leaves the tree clean — the drift check passes with the handlers
      committed
- [ ] `(manual)` the state-library lint script fails when `zustand` is added to `package.json` and
      passes when it is removed
- [ ] `(manual)` `make check` is green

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
