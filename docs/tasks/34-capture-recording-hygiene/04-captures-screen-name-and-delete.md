# 04 — Captures screen: name and delete

**Roadmap:** [34](../../roadmap/34-capture-recording-hygiene.md) · **Scope:** front-end · **Depends on:** 02, 03

## Context
- Tasks 02 and 03 give a capture a name and a way to delete it. Neither is reachable without this
  slice: the captures screen still lists hunt, start, duration, party levels and state, so two runs
  of the same hunt ten minutes apart still read identically.
- Naming at record time happens in the userscript panel (task 02). This screen is the other half —
  where a run gets named *after* the fact, once the numbers say what it was, and where a spoiled run
  gets removed.
- Deleting is irreversible and cascades to ~34k rows. It gets a confirmation step, and the
  confirmation names the capture so the operator can see which row they are about to lose.
- Non-negotiable 9 applies: this screen formats and displays. Nothing here computes.

## Technical details
- **Front-end** — a name column on the captures table. A capture with no name falls back to showing
  its hunt name, so no row renders blank.
- **Front-end** — inline rename on the row, calling task 02's rename endpoint through the generated
  client. On success, invalidate the captures list query so the table re-reads rather than being
  patched locally.
- **Front-end** — delete on the row, behind a confirmation dialog built from the existing Shadcn
  primitives in `shared/ui`. Nothing is requested until the operator confirms. On success,
  invalidate the same list query.
- **Front-end** — both mutations surface their failure in place and leave the row as it was. A
  rename that fails must not leave the new name on screen, because the screen would then disagree
  with the database.
- **Front-end** — the API client is generated. Use the hooks `make codegen` emits under
  `src/api/generated`; never hand-write a fetch, and never import the generated client outside the
  feature's own boundary (`packages/web/.oxlintrc.json` enforces this).
- **Dependencies** — task 02's and 03's routes must be in `packages/api/openapi.json` and codegen
  re-run before this compiles.

## Acceptance criteria
- [x] `(integration)` the captures table renders a capture's name, and falls back to the hunt name
      when `name` is null
- [x] `(integration)` renaming a capture calls the rename endpoint and the row shows the new name
      once the list re-reads
- [x] `(integration)` a rename that fails surfaces an error and leaves the previous name on screen
- [x] `(integration)` deleting asks for confirmation and issues no request until it is confirmed
- [x] `(integration)` cancelling the confirmation leaves the row and issues no request
- [x] `(integration)` a confirmed delete calls the delete endpoint and the row disappears from the
      table
- [x] `(integration)` a delete that fails surfaces an error and leaves the row in place

## References
- `packages/web/src/features/capture/pages/captures.page.tsx` — the table this extends, and the
  comment explaining why the query lives on the page rather than the row.
- `packages/web/src/features/capture/components/capture-row.component.tsx` — renders from props
  only; keep it that way and pass the actions in as children, as the existing link is.
- `packages/web/src/features/capture/types/capture.type.ts` — the feature's own view type over the
  generated model.
- `packages/web/src/features/capture/mocks/` — the MSW fixtures the integration tier drives from.
- `packages/web/src/api/generated/captures/captures.ts` — the generated hooks.
- `docs/architecture-web.md` — feature folders, query invalidation, and where a mutation belongs.
- Non-negotiable 9 — the front-end formats and does trivial reduces; rule-shaped calculation is the
  API's.

## Implement with
`/web-feature`
