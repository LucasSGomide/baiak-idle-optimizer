# 02 — Sync button on the characters screen

**Roadmap:** [18](../../roadmap/18-character-sync-button.md) · **Scope:** front-end · **Depends on:** 01

## Context
- The endpoint from task 01 ships with nothing calling it. This is what makes it reachable.
- The screen is stale the moment the game moves on, and the fix is one click away from where you
  already are.

## Technical details
- **Front-end** — a sync button on `characters.page.tsx` that invalidates the characters query on
  success and shows the returned counts.
- **Front-end** — pending and failure states on the button. Counts render exactly as returned; the
  front-end derives nothing (non-negotiable 9).
- **Front-end** — the token failure is its own message. A 401 means `BAIAK_TOKEN` expired and has to
  be re-copied from a logged-in browser session; a 502 means the game API failed for another reason.
  Collapsing the two into "request failed" sends you to the logs for something the API already said.
- **Front-end** — the button is disabled while the request is in flight. Snapshotting hits a
  third-party API on a button press and nothing throttles it server-side
  (`baiak-game.http.adapter.ts` has no rate limiting), so not being able to hold it down is the
  whole mitigation this item ships.
- **Front-end** — the page reaches the generated client; a `.component.tsx` renders from props and
  emits callbacks, so `.oxlintrc.json`'s component ban on the generated client stays green without
  an override (gotcha #5).
- **Front-end** — MSW handlers come from Orval's generated output, not hand-written fetch mocks.
- **Back-end** — none. Task 01 owns the endpoint.
- **Database** — none.
- **Dependencies** — none.
- **Seeders** — none.

## Acceptance criteria
- [x] `(unit)` the button renders its idle label and emits its callback on click, without importing
      the generated client
- [x] `(integration)` a successful sync renders the `seen`, `inserted` and `deduplicated` counts the
      handler returned, unchanged — no derived or recomputed figure (non-negotiable 9)
- [x] `(integration)` a successful sync invalidates the characters query and the list re-renders
      with the refreshed data
- [x] `(integration)` a 401 renders a token-expired message naming `BAIAK_TOKEN`, not a generic
      failure
- [x] `(integration)` a 502 renders a game-API failure message distinct from the token one
- [x] `(unit)` the button is disabled while the request is in flight and cannot fire a second
      request

## References
- `packages/web/src/features/character/pages/characters.page.tsx` — the screen gaining the button;
  it reads `useCharacterControllerList` from `@/api/generated/characters/characters` today.
- `packages/web/src/features/character/components/character-state-panel.component.tsx` — the
  props-and-callbacks component pattern to follow.
- `packages/web/src/features/character/mocks/character.mock.ts` — the fixtures the integration tier
  uses; the generated MSW handler joins them.
- `packages/web/src/features/planner/pages/target-context.page.tsx` — a page that already renders a
  query error state, and the closest existing model for the failure branches.
- `packages/web/src/shared/ui/` — Table, Card, Badge, Collapsible, Tooltip and the `data-table`
  wrapper; the button uses these, not hand-rolled markup.
- `packages/web/.oxlintrc.json` — cross-feature imports and the generated-client ban on
  `src/**/*.component.tsx`.
- `packages/api/src/infrastructure/adapter/baiak-game.http.adapter.ts:70-99` — the source of the 401
  and the 502, and the `hint` text it already logs: re-copy `localStorage["baiak-idle-token"]` from
  a logged-in browser session. That hint is what the token message on screen should say.
- `wiki/09-api-trpc.md` — auth is a bearer token copied from a browser session by hand, because
  login is Cloudflare Turnstile-gated. There is no re-authenticate button to offer.
- [docs/gotchas.md](../../gotchas.md) #5 (inject front-end dependencies through hooks).
- [docs/architecture-web.md](../../architecture-web.md), [docs/naming.md](../../naming.md).

## Implement with
`/web-feature`
