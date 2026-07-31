---
name: roadmap-task-breakdown
description: Break a docs/roadmap/ item into implementable task files under docs/tasks/, and sync task progress back into the roadmap. Use when the user is about to start a roadmap item, says "break this down", "split into tasks", asks what to work on next, or has finished a task and wants statuses refreshed.
---

# Break a roadmap item into tasks

A roadmap item is a commitment. A task is a **shippable vertical slice** — the smallest change
that leaves the repo green and coherent, sized so one agent session finishes it without
compaction. One task, one commit.

The task file is the whole brief. An agent implementing it should never need to open the roadmap
doc.

## Two modes

| Invocation | Does |
|---|---|
| `/roadmap-task-breakdown 03` | Break roadmap item 03 into tasks |
| `/roadmap-task-breakdown sync` | Recount checkboxes, rebuild every table and status |
| `/roadmap-task-breakdown` (bare) | Ask which. Default to `sync` if any task folder exists |

---

## Mode 1 — breakdown

### Flow

1. **Guard.** If `docs/tasks/NN-slug/` already exists, **stop**. Print the existing task list with
   progress counts and say the folder must be deleted to redo the breakdown. Never overwrite a task
   file — ticked checkboxes are the only state in `docs/` that cannot be reconstructed.
2. **Read the roadmap doc.** Only that doc. Do not preload `architecture-api.md`,
   `architecture-web.md`, `gotchas.md` or `naming.md`.
3. **Check dependencies.** If a dependency is not `done`, say so once and continue — not a gate.
   Breaking down ahead of time is fine.
4. **Propose the slice list and stop.** Table only, no files written:

   ```
   Proposed breakdown of roadmap 01 (5 tasks):

     01  api package scaffold + config module   back-end   deps: —
     02  postgres compose + drizzle-kit         back-end   deps: 01
     03  reference tables (11)                  back-end   deps: 02
     04  provenance + game_snapshot             back-end   deps: 02
     05  owned tables (7)                       back-end   deps: 02

   Approve, or tell me what to merge / split / reorder.
   ```
5. **On approval, write everything in one pass**: the task files, the folder README, and the
   `docs/tasks/README.md` row. Set the roadmap doc's `**Status:**` to `in-progress` and rebuild
   `docs/roadmap/README.md`.

### Slicing rules

Slice **vertically**, never by architectural layer. "All Drizzle schemas" is not a task; "reference
tables, migration and mappers" is. A slice that cannot be described without the word "and" three
times is two slices.

The roadmap doc's Technical Details bullets are the raw material — group them into slices, don't
map them one-to-one.

Caps, enforced:

| Rule | Cap |
|---|---|
| Tasks per roadmap item | 2–8 |
| Acceptance criteria per task | 3–10 |
| Technical details bullets per task | 8 |
| Context | 2000 chars |

Over the criteria cap means the slice is really two tasks — split it. Under it means it should
merge into a sibling. An item too small to justify two tasks still gets a folder with one task
file, so the shape stays uniform.

### Numbering

Task numbers are per-folder, zero-padded, starting at `01`. **Permanent IDs — never renumbered,
never reused**, same rule as roadmap numbers. Filename is `MM-kebab-slug.md`.

Folder name is the roadmap doc's own filename without `.md`: `docs/tasks/01-database-foundation/`.

### Template

`docs/tasks/NN-roadmap-slug/MM-task-slug.md`:

```markdown
# MM — Title

**Roadmap:** [NN](../../roadmap/NN-roadmap-slug.md) · **Scope:** back-end · **Depends on:** 01, 02

## Context
- Why this slice exists. ≤2000 chars.

## Technical details
- **Database** — …
- **Back-end** — …

## Acceptance criteria
- [ ] `(integration)` migration creates `monster` with a unique constraint on the natural key
- [ ] `(integration)` upserting the same natural key twice leaves one row
- [ ] `(unit)` MonsterMapper maps a row to a Monster without importing the Drizzle schema

## References
- …

## Implement with
`/api-feature`
```

**Header fields**

- `Roadmap` — breadcrumb for provenance. It is **not** required reading; everything needed to
  implement is in this file.
- `Scope` — `back-end` · `front-end` · `full-stack`. Drives which standards the implementing agent
  reads and which skill it uses. `full-stack` means both, so prefer splitting when the halves are
  independently shippable.
- `Depends on` — **sibling task numbers only**, or `—`. Never reference a task in another folder;
  cross-item ordering lives in `docs/roadmap/README.md`. Never restate the parent's dependencies.
- No `Status` field. No `Estimate`. Status is derived (see below).

**Sections**

- **Context** — why this slice, not why the roadmap item. Bullets only.
- **Technical details** — copied from the parent's bullets, keeping only what this slice needs,
  same `**Area**` prefixes (`**Back-end**`, `**Front-end**`, `**Database**`, `**Dependencies**`,
  `**Seeders**`). Copy verbatim where possible; the parent is not read again at implementation time,
  so anything omitted is lost.
- **References** — the parent's Technical References that bear on this slice, plus the standards
  docs the scope implies. Always cite the relevant `docs/gotchas.md` number when one applies.
- **Implement with** — `/api-feature`, `/web-feature`, or both for `full-stack`.

### Acceptance criteria

Criteria are the deliverable. They double as the TDD red phase, so each one is a **single
observable behavior** with the test level that proves it:

- `(unit)` — colocated Jest spec
- `(integration)` — `@testcontainers/postgresql` against real Postgres
- `(e2e)` — Playwright in `packages/web`
- `(manual)` — verified by hand; must be rare, and never used for anything testable

Write them so a passing test can be pointed at each one. `- [ ] (integration) upserting the same
natural key twice leaves one row` is a criterion. `- [ ] the DAO works` is not.

Derive them from the parent's bullets and from the `CLAUDE.md` non-negotiables that the slice
touches — a slice that maps rows to domain objects gets a criterion asserting gotcha #3.

---

## Mode 2 — sync

Nothing in markdown computes. Sync is what makes derived status real. Run it after finishing a
task.

1. Count `- [x]` vs total checkboxes in every `docs/tasks/*/[0-9]*.md`.
2. Derive each task's status: `0 ticked` = not-started · `some` = in-progress · `all` = done.
3. Rebuild every `docs/tasks/NN-slug/README.md` table.
4. Rebuild `docs/tasks/README.md`.
5. For each roadmap item whose tasks are **all** done, set its doc's `**Status:**` to `done`.
   An item with at least one ticked box and not all done is `in-progress`.
6. Rebuild `docs/roadmap/README.md` — this is what moves newly-unblocked items into **Ready**, and
   an item that just flipped to `done` out of **Ready** and into the **Done** section (sorted by
   number asc). `done` items never stay in **Ready**.
7. **Retire the breakdown of every item that is now `done`** — see below. A `done` item never keeps
   a live task folder.

Sync never edits a task file. It only reads checkboxes and writes tables and roadmap statuses — the
one exception is step 7, which deletes them.

Report what changed: which tasks advanced, which roadmap items flipped, which items became Ready,
and which breakdowns were retired.

### Retiring a finished breakdown

A task folder is scaffolding for work in flight. Once the item is `done` it is a second, staler copy
of what the code already says — so it goes, and the part worth keeping moves onto the roadmap doc.

For each roadmap item whose status is `done` and which still has a `docs/tasks/NN-slug/` folder:

1. Add or extend `## As built` on the roadmap doc, **above `## Blockers:`** when one exists. Bullets
   only, same rules as everywhere else.
2. `git rm -r docs/tasks/NN-slug/`.
3. Rebuild `docs/tasks/README.md`. When no breakdown is left, the table is replaced by
   `_No breakdown is open. Create one with `/roadmap-task-breakdown NN`._`
4. Add the item's number to the "Items … are `done`" sentence in that file's prose. That prose is
   the only hand-written line sync is allowed to touch.

**`## As built` is what the breakdown learned that the plan did not** — a decision that came out
differently, a constraint nobody saw, a test that had to be shaped a certain way. It is not a
summary of the item and it is not a list of files. If a bullet would still be true had the work
never happened, cut it. An item that taught nothing gets one line saying so.

Never retire a breakdown whose item is not `done`. Ticked checkboxes are sacred, and so is an open
folder.

### Table formats

`docs/tasks/README.md` — one row per roadmap item with a breakdown, ordered by roadmap number:

```markdown
| # | Roadmap item | Tasks | Progress | Status |
|---|---|---|---|---|
| [01](01-database-foundation/) | Database foundation | 5 | 2/5 | in-progress |
```

`docs/tasks/NN-slug/README.md` — one row per task, ordered by task number:

```markdown
| # | Task | Scope | Depends on | Criteria | Status |
|---|---|---|---|---|---|
| [01](01-api-package-scaffold.md) | API package scaffold | back-end | — | 3/3 | done |
| [03](03-reference-tables.md) | Reference tables | back-end | 02 | 3/5 | in-progress |
```

Prose above a table is hand-written — regenerate the table, leave the prose alone.

---

## Rules

- Bullets only, no prose paragraphs. Every bullet is a decision or a fact.
- Never duplicate a roadmap dependency into a task's `Depends on`.
- Never write a task that spans two roadmap items.
- A criterion with no test level is not a criterion.
- Ticked checkboxes are sacred. No mode of this skill removes one.
