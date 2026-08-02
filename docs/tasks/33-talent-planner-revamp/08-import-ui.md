# 08 — Import: paste a code, or load from my character

**Roadmap:** [33](../../roadmap/33-talent-planner-revamp.md) · **Scope:** front-end · **Depends on:** 05, 06

## Context

- Export already emits a `BT1-` code from the screen; with task 05's endpoint in place, a build can
  finally come back. Until then a build leaves the app one way and never returns.
- The second door is the one that matters day to day: seeding the planner from the character's
  **actual** current talents, so a respec is planned against what is really allocated rather than
  from an empty tree. `SnapshotTalentResponseDto` already exists on the character read.
- The `BT1-` code is the save format — there is no saved-build list to build, and no
  client-side code construction: the architecture test greps for a `BT1-` literal in this folder.

## Technical details

- **Front-end** — an "import from my character" action seeding the allocation from the latest
  snapshot's talents, alongside the paste-a-code box. `SnapshotTalentResponseDto` already exists.
- **Front-end** — the paste box posts the code to the import endpoint and applies the decoded
  vocation, level and ranks together. It never parses the code itself; the code carries the vocation
  letter and the level, so the screen sets all three from the response.
- **Front-end** — a rejected code shows the API's own message and leaves the current allocation
  untouched, the same way an illegal allocation shows the API's violations rather than a guess.
- **Front-end** — importing from a character sets the vocation to that character's, because a build
  is per vocation and carrying ranks across would propose another tree's nodes — the page already
  clears the allocation on a vocation change for exactly that reason.
- **Front-end** — a snapshot can be stale by design (a level on the characters screen lagging is the
  dedupe working); the action should say which snapshot it loaded rather than implying it is live.

## Acceptance criteria

- [x] `(integration)` pasting a valid `BT1-` code applies the decoded vocation, level and ranks to
      the planner in one step (MSW)
- [x] `(integration)` a code the API rejects shows the API's message and leaves the existing
      allocation and level unchanged
- [x] `(integration)` "import from my character" seeds the allocation from the latest snapshot's
      talents and switches the vocation to that character's
- [x] `(integration)` a character with no snapshot talents surfaces that, rather than silently
      seeding an empty tree
- [x] `(unit)` the imported allocation renders on the graph — ranked nodes show their held rank and
      the tree repaints
- [x] `(unit)` no `BT1-` literal and no code construction exists in the feature folder;
      `planner-calculation.architecture.test.ts` passes unchanged

## References

- `packages/api/src/entry-point/http/dto/character-response.dto.ts:25` — `SnapshotTalentResponseDto`
  (`nodeGameKey`, `nodeName`, `rank`), already on the character read.
- `packages/web/src/features/planner/planner-calculation.architecture.test.ts` — the "never builds an
  import code of its own" grep.
- `packages/web/src/features/planner/pages/talent-planner.page.tsx` — the vocation-change handler
  that clears the allocation, and the page-owns-the-queries rule.
- `packages/api/src/domain/value-object/build-code.vo.ts:29` — `BUILD_CODE_FORMAT`, the shape the
  error message quotes; the screen shows it rather than restating it.
- A stale level on the characters screen is the snapshot dedupe working, not a bug — say which
  snapshot was loaded rather than implying it is live.
- Non-negotiable 9 · `docs/architecture-web.md` · `docs/naming.md`.

## Implement with

`/web-feature`
