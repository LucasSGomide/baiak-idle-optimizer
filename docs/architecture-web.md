# Front-end architecture — `packages/web`

Stack: React, Vite, Tanstack Router, Tanstack Query, Orval (API client codegen), MSW, Vitest,
Shadcn, Tailwind, Playwright.

Naming follows [docs/naming.md](naming.md); the [gotchas](gotchas.md) apply here as they do to the
API. Where this doc and naming.md disagree, naming.md wins.

## Layout

```
src/
  app/                    router tree (code-based), providers, root layout
  features/<feature>/     flat: *.page.tsx, *.component.tsx, *.hook.ts, *.type.ts, tests, mocks
  shared/
    ui/                   Shadcn components (generated, lightly edited)
    hooks/
    lib/                  pure helpers
  api/
    generated/            Orval output — never edited by hand
    client.ts             fetch instance Orval is configured to use
  config/                 typed env access (see gotcha #6)
e2e/                      Playwright specs
```

A feature folder is **flat**. The mandatory purpose suffix already says what each file is, so
`components/`, `pages/` and `hooks/` subfolders buy nothing at this size. Split a feature into
subfolders once it exceeds roughly eight files — per feature, not repo-wide.

A feature owns its components, pages, hooks and mocks. Cross-feature reuse gets promoted to
`shared/`; features never import from each other's internals.

## Data access

- All server calls go through the **Orval-generated** hooks/functions in `api/generated`. Do not
  hand-write fetch calls, and do not edit generated files — change the API's OpenAPI output instead
  and regenerate.
- A page may call a generated hook directly. Wrap it in a feature hook (`use-<thing>.hook.ts`) when
  the wrapper **earns its file**: `select` shaping or derivation, combining several calls, error
  mapping, or reuse across pages. A pass-through wrapper is noise — don't add one for symmetry.
- Components render from props. That, not the wrapper hook, is what makes them testable: a
  component test passes data in, and only the page above it touches a query.

### Codegen pipeline

The OpenAPI document is a build artifact, not a live endpoint:

1. `make api-openapi` boots Nest without listening and writes `packages/api/openapi.json`.
2. `make web-codegen` runs Orval against that file into `src/api/generated`. (`make codegen` does
   both.)
3. Both the spec and the generated client are **committed**. CI re-runs both and fails on
   `git diff --exit-code` — that is the drift check. Nothing in the pipeline needs a running server
   or a database.

Regenerating is therefore part of any API contract change, in the same commit.

## Environment

Only `VITE_`-prefixed variables reach the browser bundle. `src/config` reads and validates them once
and exports a typed object; nothing else touches `import.meta.env` (gotcha #6). The API base URL is
`VITE_API_URL`, consumed by `api/client.ts` — there is no dev proxy, so dev and deployed builds take
the same code path.

Each variable is declared in `src/vite-env.d.ts` and read with **dot access**. Vite replaces
`import.meta.env.VITE_X` statically at build time; `import.meta.env['VITE_X']` is not replaced and
is `undefined` in a production bundle. Values come from `.env` (copy `.env.example`) or from a
`VITE_`-prefixed shell variable; both are inlined at build time.

## Routing

Routes are **code-based**: `createRoute()` definitions live in `src/app/`, each pointing at a
`features/**/*.page.tsx`. File-based routing would derive URLs from filenames and force route files
to drop the `.page.tsx` suffix, so it is not used.

## Testing

- **Unit/component** — render with data passed as props, or with the feature's hooks stubbed.
  `*.test.tsx`.
- **Integration** — the real page, real hooks, Tanstack Query and **MSW**, in jsdom.
  `*.integration.test.tsx`. This is the tier that covers "the page renders what the API returns",
  including empty and null states.
- **E2E** — Playwright in `e2e/`, driving a browser against a **real** API. Reserved for journeys a
  jsdom render cannot prove: navigation, mutations, real network behaviour. Not yet scaffolded; it
  lands with the first feature that needs it, rather than being spent on assertions the integration
  tier already makes.

MSW handlers are colocated with the feature they serve, as `<feature>.msw.mock.ts`, and are derived
from the generated types so they drift with the contract instead of silently going stale. The shared
`setupServer` wiring lives in `vitest.setup.ts` at the package root.

## Enforced rules

`packages/web/.oxlintrc.json` encodes what this doc would otherwise only assert, via
`no-restricted-imports` overrides. A violation names the rule it broke; the fix is moving the code,
never adding an override.

1. A feature never imports another feature's internals — promote to `shared/` instead.
2. `api/generated` is imported only from `src/api`, feature hooks and pages — never from a
   `*.component.tsx` or anything in `shared/`.
3. `process.env` is not read at all. `import.meta.env` is read only inside `src/config` — oxlint has
   no `no-restricted-syntax`, so this one is a grep in the `lint:env` script rather than a lint
   rule. Same gate, less elegance.

`make check-fast` runs both packages' lint and typecheck plus every non-Docker test;
`make codegen-check` proves the committed spec and client are current. All three gates are in CI.

## Styling

Tailwind utilities in markup; Shadcn primitives in `shared/ui`. No CSS modules, no styled-components.
Design tokens live in the Tailwind config, not in per-component constants.
