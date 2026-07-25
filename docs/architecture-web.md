# Front-end architecture — `packages/web`

> **Status: proposal, pending approval.** Naming standards ([docs/naming.md](naming.md)) and the
> gotchas are already binding; the folder structure below is a suggestion. Revise it before the
> first feature lands rather than after.

Stack: React, Vite, Tanstack Router, Tanstack Query, Orval (API client codegen), MSW, Shadcn,
Tailwind, Playwright.

## Layout

```
src/
  app/                    router tree, providers, root layout
  features/<feature>/
    components/           *.component.tsx
    pages/                *.page.tsx        ← routes point here
    hooks/                *.hook.ts         ← data access + DI seam
    types/                *.type.ts
  shared/
    ui/                   Shadcn components (generated, lightly edited)
    hooks/
    lib/                  pure helpers
  api/
    generated/            Orval output — never edited by hand
    client.ts             fetch instance Orval is configured to use
  config/                 typed env access (see gotcha #6)
  test/
    msw/                  request handlers shared by tests and dev
e2e/                      Playwright specs
```

A feature owns its components, pages and hooks. Cross-feature reuse gets promoted to `shared/`;
features never import from each other's internals.

## Data access

- All server calls go through the **Orval-generated** hooks/functions in `api/generated`. Do not
  hand-write fetch calls, and do not edit generated files — change the API's OpenAPI output instead
  and regenerate.
- Wrap generated hooks in a feature hook (`use-<thing>.hook.ts`) that owns query keys, `select`
  shaping and error mapping. Components consume the feature hook, never the generated hook directly.

## Dependency injection via hooks

Components take behaviour from hooks, never from imported singletons (gotcha #5). A component under
test is rendered with its hooks stubbed; a hook under test is exercised against MSW handlers. This is
the reason for the wrapper-hook rule above.

## Testing

- **Unit/component** — render with the feature's hooks stubbed. `*.test.tsx`.
- **Integration** — real hooks + Tanstack Query + **MSW** handlers from `test/msw`.
  `*.integration.test.ts(x)`.
- **E2E** — Playwright in `e2e/`, against the app with a real API.

MSW handlers should be derived from the OpenAPI spec where practical so they drift with the contract
instead of silently going stale.

## Styling

Tailwind utilities in markup; Shadcn primitives in `shared/ui`. No CSS modules, no styled-components.
Design tokens live in the Tailwind config, not in per-component constants.
