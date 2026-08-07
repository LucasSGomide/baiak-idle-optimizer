# 05 — Alert-dialog primitive and the ⋯ row action menu

**Roadmap:** [53](../../roadmap/53-captures-table-revamp.md) · **Scope:** front-end · **Depends on:** 04

## Context
- Rename and Delete sit inline as always-visible buttons, so the widest column on the screen is the
  one used least often.
- `capture-delete-button.component.tsx:23` states the missing dialog primitive: the delete
  confirmation is hand-rolled today and the repo has no alert dialog.
- Task 04 made the whole row clickable. Folding a menu trigger, a text input and two buttons into a
  clickable `<tr>` is the one place this item can regress, so it ships as its own slice with its own
  integration coverage.

## Technical details
- **Front-end** — new `shared/ui/alert-dialog.tsx` over `@radix-ui/react-alert-dialog` for the
  delete confirmation, which keeps naming the capture the way
  `capture-delete-button.component.tsx` does today. Focus trap, Escape-to-cancel and focus restored
  to the ⋯ trigger come from the primitive, not from hand-written handlers.
- **Front-end** — the Actions cell becomes a `MoreHorizontal` trigger over `DropdownMenu` (already
  a dependency) with `Pencil` Rename and `Trash2` Delete.
- **Front-end** — picking Rename puts focus in the Name cell's input; Save/Cancel stay as they are,
  with Enter saving and Escape cancelling.
- **Front-end** — the ⋯ trigger, the rename input and its Save/Cancel stop propagation so they
  never navigate.
- **Front-end** — `packages/web/.oxlintrc.json` forbids a `*.component.tsx` reaching the generated
  client, so the rename and delete mutations stay on the page and reach the menu and dialog as
  props — the same shape `captures.page.tsx:141` uses today. The fix for a violation is moving the
  code, never adding an override.
- **Dependencies** — `@radix-ui/react-alert-dialog` is new to `packages/web`; `lucide-react`
  arrived in task 04.

## Acceptance criteria
- [x] `(unit)` the Actions cell renders a single ⋯ trigger, and Rename and Delete appear only once
      the menu is open
- [x] `(integration)` opening the ⋯ menu does **not** navigate away from `/captures`
- [x] `(integration)` picking Rename puts focus in the Name cell's input, and typing then pressing
      Enter saves without navigating
- [x] `(integration)` pressing Escape while renaming cancels and leaves the original name
- [x] `(integration)` clicking Save on the rename input saves without navigating
- [x] `(integration)` picking Delete opens the alert dialog naming the capture, and cancelling
      leaves the row in place
- [x] `(integration)` dismissing the dialog with Escape restores focus to the ⋯ trigger
- [x] `(integration)` confirming the delete dialog calls the delete mutation the page passed in
- [x] `(unit)` neither the action menu nor the dialog component imports the generated API client

## References
- `packages/web/src/features/capture/components/capture-delete-button.component.tsx:23` — states
  the missing dialog primitive this item adds.
- `packages/web/src/features/capture/pages/captures.page.tsx:141` — the prop shape the mutations
  keep.
- `packages/web/src/shared/ui/multi-select.tsx` — already built on Radix `DropdownMenu`, so the
  action menu reuses a known primitive.
- `packages/web/src/features/capture/pages/captures.page.integration.test.tsx` — where the
  no-navigate coverage lands.
- [docs/architecture-web.md](../../architecture-web.md), [docs/design.md](../../design.md),
  [docs/naming.md](../../naming.md).
- [docs/gotchas.md](../../gotchas.md) — **#5**, components receive data and behaviour from hooks;
  hooks are the only place that touches the generated client. This is what the oxlint
  `no-restricted-imports` rule on `*.component.tsx` encodes.

## Implement with
`/web-feature`
