---
name: branch
description: Open a working branch for a roadmap item, or close one by fast-forwarding it into main and deleting it. Use when the user is about to start implementing a task breakdown, says "start 36", "branch for this", "let's implement", or — at the other end — says the work is finished, "merge this", "wrap up", "close the branch".
---

# Branch

A roadmap item is worked on its own branch and lands on `main` as a fast-forward. Nothing else
touches `main` directly.

## Two modes

| Invocation | Does |
|---|---|
| `/branch 36` | Cut `{type}/36-{slug}` off `main` and check it out |
| `/branch merge` | Fast-forward the current branch into `main`, delete it |

`/branch` with no argument: if the current branch is a working branch, that is `merge`; if it is
`main`, that is start, and the item number comes from the open task folders.

**Never push.** Not in either mode, not as a follow-up offer. Publishing `main` is the user's call
and they make it by hand.

---

## Mode 1 — start

Trigger: the task breakdown exists and implementation is about to begin.

1. **The breakdown must exist.** `ls -d docs/tasks/NN-*/` — no folder means there is nothing to
   implement yet. Stop and point at `/roadmap-task-breakdown NN`.
2. **The tree must be clean.** `git status --porcelain`. Uncommitted work belongs to whatever came
   before; stop and say so, with `/commit` as the way out. Never stash on the user's behalf.
3. **Start from `main`.** If the current branch is already a working branch, its work has not
   landed — stop rather than branching off a branch.
4. **Name it** `{type}/{NN}-{slug}`:
   - `type` is `feature`, `fix` or `refactor`, read off the roadmap doc: new capability →
     `feature`, restoring intended behaviour → `fix`, changing shape without changing behaviour →
     `refactor`. Say which you picked in one line; do not ask.
   - `slug` is the roadmap file's own slug — `36-userscript-auto-update.md` → `36-userscript-auto-update`.
     Trim to the first three or four words if it runs past ~40 characters. Never invent a new one:
     the roadmap number and slug are what make the branch findable a month later.
5. `git checkout -b {type}/{NN}-{slug}` and report the branch and which task is first, reading
   `docs/tasks/NN-*/README.md` for the order and the `Depends on` column.

If the branch already exists, check it out instead of failing — resuming an item is the same
request.

---

## Mode 2 — merge

Trigger: every task is implemented and committed.

Each step below is a refusal, not a warning. A `main` that is green and complete is the whole point
of the branch; landing "nearly done" work on it defeats it.

1. **Nothing uncommitted.** `git status --porcelain` must be empty. Otherwise stop — `/commit`
   first.
2. **Every acceptance criterion ticked.** Count `- [ ]` across `docs/tasks/NN-*/[0-9]*.md`. Any
   unticked box refuses the merge; list them verbatim so the user sees exactly what is open.

   A `(manual)` criterion is not an exception. The way past it is to *do* the check and tick it —
   that is the only thing the box means. If the user says it passed, tick it and continue.
3. **The gate passes.** `make check-fast`. Not `make check`: the integration tier needs Docker, and
   the report-parity fixtures it wants are gitignored, so it fails for reasons that have nothing to
   do with the branch.
4. **Retire the breakdown.** With every box ticked the item is `done`, and a `done` item never
   keeps a live task folder. Follow **Mode 2 — sync** and **Retiring a finished breakdown** in
   `.claude/skills/roadmap-task-breakdown/SKILL.md` — that is the one copy of the procedure. Its
   `docs(roadmap): record NN as built and retire its breakdown` commit is the last commit on the
   branch, never folded into anything else.
5. **Fast-forward and delete:**

   ```
   git checkout main
   git merge --ff-only {branch}
   git branch -d {branch}
   ```

   `--ff-only` on purpose: this history has no merge commits and gains nothing from one. `-d`, not
   `-D` — it refuses a branch that is not merged, which is the safety net for step 5 going wrong.
6. **Report** the commits that landed and the roadmap item now `done`. Say that `main` is unpushed,
   once, and stop there.

### When `--ff-only` refuses

`main` moved while the branch was open. Do not turn it into a merge commit and do not rebase
silently — say `main` is ahead, show `git log --oneline main ^{branch}`, and let the user choose
between rebasing the branch and something else.
