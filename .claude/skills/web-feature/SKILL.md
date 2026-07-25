---
name: web-feature
description: Scaffold or extend a front-end feature in packages/web — pages, components, hooks, routes, Tanstack Query usage, Orval client regeneration, MSW handlers or Playwright specs. Use when the user asks to add a screen, component, hook or route to the React app, wire it to the API, or review front-end code against project standards.
---

# Front-end feature

Read [docs/architecture-web.md](../../../docs/architecture-web.md) (still a **proposal** — flag any
structural disagreement instead of silently deviating), [docs/naming.md](../../../docs/naming.md) and
[docs/gotchas.md](../../../docs/gotchas.md).

## Build order

1. **Contract first.** If the endpoint exists, regenerate the Orval client and read the generated
   types. If it doesn't, the API side comes first — don't hand-write a fetch call to fill the gap.
2. **Feature hook** — `features/<feature>/hooks/use-<thing>.hook.ts` wraps the generated hook and
   owns query keys, `select` shaping and error mapping. This is the only place the generated client
   is imported.
3. **MSW handlers** in `test/msw` for the endpoints the feature uses.
4. **Components** — `components/*.component.tsx`, presentational, data in via props or the feature
   hook. No direct imports of the API client, storage or router singletons (gotcha #5).
5. **Page** — `pages/*.page.tsx`, composes components, owns layout and loading/error states.
6. **Route** — register in `app/` (Tanstack Router). The route file points at the page, holds no
   logic.
7. **Tests** — component tests with the hooks stubbed; `.integration.test.tsx` with real hooks +
   Tanstack Query + MSW; Playwright spec in `e2e/` for the happy path.

## Rules that get violated most

- **Never edit `src/api/generated/`.** Wrong shape means fix the OpenAPI output in `packages/api`
  and regenerate.
- **Never `jest.mock` a deep module path.** If a test needs that, the dependency should have come in
  through a hook.
- Features do not import each other's internals — promote shared code to `shared/`.
- Tailwind utilities in markup; tokens in the Tailwind config. No per-component style constants.
- Env vars only through `src/config`, only `VITE_`-prefixed (gotcha #6).

## Before you call it done

- [ ] Every new file has a purpose suffix (`.component.tsx`, `.page.tsx`, `.hook.ts`, …).
- [ ] Generated client untouched; regenerated if the contract moved.
- [ ] MSW handlers cover every request the feature makes.
- [ ] `pnpm --filter web lint` and tests pass — report real output.
