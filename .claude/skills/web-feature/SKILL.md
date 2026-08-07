---
name: web-feature
description: Scaffold or extend a front-end feature in packages/web — pages, components, hooks, stores, routes, Tanstack Query usage, Orval client regeneration or Playwright specs. Use when the user asks to add a screen, component, hook or route to the React app, wire it to the API, or review front-end code against project standards.
---

# Front-end feature

Read [docs/architecture-web.md](../../../docs/architecture-web.md), [docs/naming.md](../../../docs/naming.md)
and [docs/gotchas.md](../../../docs/gotchas.md). Anything that renders markup is also held to
[docs/design.md](../../../docs/design.md) — colour tokens, the four query states, keyboard and focus.

## First question, every time: does this belong on the back-end?

**The front-end is deliberately dumb.** If a number appears on screen, the API should have sent that
number. Formatting and a trivial reduce over data already on the page are fine. Filtering, sorting by
a derived key, diffing, ranking, bracketing, thresholds, anything encoding a game rule — that is a
new API field, not a `.util.ts`.

If doing it back-end is disproportionately expensive, or the web genuinely holds information the API
does not, **flag it and get agreement before writing it**. Writing it quietly is a review blocker.

## Build order

1. **Contract first.** If the endpoint exists, regenerate the Orval client (`make codegen`) and read
   the generated types. If it doesn't — or if it doesn't return what the screen needs — the API side
   comes first. Never hand-write a fetch call or derive the missing field locally to fill the gap.
2. **Feature hook** — `features/<feature>/hooks/use-<thing>.hook.ts`, but only when it earns its
   file: `select` shaping, combining calls, error mapping, or reuse across pages. A page may call a
   generated hook directly; a pass-through wrapper is noise.
3. **Components** — `components/*.component.tsx`, presentational, data in via props. No direct
   imports of the API client, storage or router singletons (gotcha #5).
4. **Page** — `pages/*.page.tsx`, composes components, owns layout and loading/error states.
5. **Route** — register in `app/` (Tanstack Router). The route file points at the page, holds no
   logic.
6. **Tests** — component tests with data passed in as props; `.integration.test.tsx` with real hooks
   + Tanstack Query + generated MSW handlers; Playwright spec in `e2e/` only for what jsdom cannot
   prove.

## State, in order

Server state is Tanstack Query. UI state is `useState` where it is used, or Tanstack Router search
params if it should be linkable. A React Context `*.store.tsx` appears only when prop-drilling
actually hurts. **No Zustand, Redux or Jotai** — the library is not installed and adding one is a
decision, not a step.

## Rules that get violated most

- **Never edit `src/api/generated/`.** Wrong shape means fix the OpenAPI output in `packages/api`
  and regenerate. That includes the MSW handlers — they are generated too; hand-written
  `*.msw.mock.ts` files do not exist.
- **Never `vi.mock` a deep module path.** If a test needs that, the dependency should have come in
  through a hook or a prop.
- Features do not import each other's internals — promote shared code to `shared/`. Inside a feature
  import relatively, never via `@/features/...`.
- Suffixes are a closed set: `.page.tsx`, `.component.tsx`, `.hook.ts`, `.store.tsx`, `.util.ts`,
  `.type.ts`, `.mock.ts`, `.router.ts`. `.harness.tsx` is retired — bootstrap lives in
  `vitest.setup.ts` and `src/test/render.setup.tsx`.
- Tailwind utilities in markup; tokens in the Tailwind config. No per-component style constants.
- Env vars only through `src/config`, only `VITE_`-prefixed (gotcha #6).

## Before you call it done

- [ ] No calculation in `packages/web` that encodes a rule — or it was flagged and agreed.
- [ ] Every new file has a suffix from the closed list.
- [ ] Generated client and MSW handlers untouched; regenerated if the contract moved.
- [ ] Server state in Query, UI state local or in the URL, no new state library.
- [ ] `make check-fast` is green — report real output.
- [ ] **If this came from a `docs/tasks/` file: tick every acceptance criterion you actually
      proved, and only those. A criterion with no passing test behind it stays unticked — say
      which and why.** Then run `/roadmap-sync`, which turns those ticks into statuses and
      ordering. `make check-fast` fails if you skip it.
