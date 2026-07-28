---
name: roadmap-task-review
description: Audit an existing docs/tasks/ breakdown against its roadmap item and fix the gaps in place. Use after /roadmap-task-breakdown, when the user says "review the breakdown", "find gaps in the plan", "did we miss anything", or before starting work on a task folder.
---

# Review a task breakdown

`/roadmap-task-breakdown` writes the plan. This skill checks whether that plan actually covers the
roadmap item, and **applies the fixes itself**. It is not a planning conversation — it reads,
decides, edits, and reports.

Invocation: `/roadmap-task-review 04` — the roadmap item number, or the task folder name. Bare
invocation with exactly one task folder present reviews that one; with several, ask which.

The user does not want to read the reasoning. Apply, then report a short table. Prompt only when a
rule below says to stop.

---

## What is read

1. `docs/roadmap/NN-slug.md` — the parent, in full.
2. Every `docs/tasks/NN-slug/[0-9]*.md`.
3. `CLAUDE.md` non-negotiables, and the `docs/gotchas.md` entries the tasks cite.

Do **not** preload `architecture-api.md`, `architecture-web.md` or `naming.md`. Open one only if a
specific gap turns on it.

## The write barrier

A task file with **any** `- [x]` is read-only. Work has started against those criteria; rewriting
them invalidates finished work.

- Tasks with zero ticked boxes: edit freely.
- Tasks with any ticked box: report the gap in the summary under **Not applied**, never edit.
- New tasks: append at the next free number. Never renumber, never reuse a number, never delete a
  task file.

Ticked checkboxes are sacred — no path through this skill removes or rewrites one.

---

## Gap classes

Exactly three. Slicing shape and dependency ordering are **out of scope** — do not flag a task for
being layer-sliced, mis-sized, or wrongly ordered, and do not rewrite an existing `Depends on`.

### 1. Fidelity to the roadmap

The parent is not read again at implementation time, so anything dropped in the breakdown is lost.

- Walk every parent **Technical Details** bullet. Each must appear in at least one task's Technical
  details, verbatim or narrowed to that slice. A bullet in no task is a gap.
- Same for **Technical References** — each must be cited by the task it bears on.
- A bullet that was reworded into something weaker or ambiguous is a gap; restore the parent's
  wording.
- A gotcha the parent invokes must be cited by the tasks that touch it.

Fix: add the bullet or reference to the task that owns it. If it belongs to no existing task, it is
a gap of class 3.

### 2. Criteria quality

Criteria are the deliverable and the TDD red phase.

- Every criterion carries a level: `(unit)` · `(integration)` · `(e2e)` · `(manual)`. Missing level
  is a gap — infer the right one from what the criterion asserts.
- `(manual)` on anything testable is a gap. Rewrite it at the level that can prove it.
- A criterion that is not a single observable behavior is a gap. `the DAO works` becomes the
  behaviors it was standing in for.
- 3–10 criteria per task. Under 3 usually means behaviors are missing — add them. **Over 10 means
  the slice is really two tasks: stop and ask**, since splitting is out of scope here.
- Non-negotiables the slice touches must be asserted. A slice mapping rows to domain objects gets a
  criterion for gotcha #3; one exposing an enum gets one for `enumName`; one reading env gets one
  for the `config` module.

Fix: rewrite the criterion in place, or append new ones, keeping the cap.

### 3. Missing slices

Something the roadmap item commits to that no task covers.

- Derive it only from the parent doc — never from what would be "nice to have". If it is not in the
  roadmap item, it is not a gap.
- Prefer folding the orphan into an existing untouched task. Write a new task file only when it
  cannot fit one without breaking the criteria cap or the vertical-slice rule.
- A new task uses the same template as `/roadmap-task-breakdown`, at the next free number, with
  `Depends on` naming the siblings it genuinely needs.
- **Stop and ask** before writing a new task file if it would push the folder over 8 tasks.

---

## After applying

1. Rebuild `docs/tasks/NN-slug/README.md` and the `docs/tasks/README.md` row — new tasks and new
   criteria change the counts. Same table formats as `/roadmap-task-breakdown` sync mode; leave
   hand-written prose above the tables alone.
2. Do not touch roadmap statuses. Review changes no checkbox, so no status moves.

## Report

One table, newest gap class first. No prose walkthrough, no restating what the tasks now say.

```
Reviewed 04-capture-ingestion — 6 tasks, 4 gaps applied, 1 not applied.

  fidelity   03  "fx events keyed by effect id, not name" was dropped from the parent
  criteria   05  two criteria had no test level → (e2e)
  criteria   05  "the list renders" split into 3 observable behaviors
  missing    07  new task: capture deletion — parent commits to it, no task covered it

  not applied  02  gotcha #3 not asserted — task has ticked boxes, fix by hand
```

Each line is `class · task · what the gap was`. The "why it happened" is the gap itself — do not
add a paragraph explaining it.

If nothing is found, say so in one line.

## Rules

- Apply first, report after. Never present findings for approval.
- Only stop to ask when a rule above says so: criteria over cap, folder over 8 tasks, or a bare
  invocation with several folders.
- Never edit a task file that has a ticked box.
- Never renumber, delete, or merge a task.
- Never invent scope the roadmap item does not commit to.
