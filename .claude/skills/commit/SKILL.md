---
name: commit
description: Commit the current work as one or more small semantic commits. Use when the user asks to commit, save, or check in changes, or says "commit this".
---

# Commit

Small, semantic, subject-only commits. Split unrelated work without asking.

## 1. Read the diff

```
git status --porcelain && git diff HEAD && git diff --cached
```

Untracked files count as changes — inspect them too. If nothing is changed, say so and stop.

## 2. Lint and format the changed files

Only if `package.json` exists at the repo root (the app isn't scaffolded yet — skip silently when
it's absent, and always skip for `.md`-only changes):

```
pnpm oxlint <changed files> && pnpm prettier --write <changed files>
```

Fix what lint reports if it's part of the work you're committing. If a failure comes from code you
didn't touch, report it and commit anyway. Never run the test suite here.

## 3. Retire any finished breakdown

Cheap check, every time — a `done` roadmap item must never keep a live task folder, and the moment
it goes stale is the commit that finished it.

```
grep -l '^\*\*Depends on:.*\*\*Status:\*\* done' docs/roadmap/*.md | grep -oE '[0-9]{2}' | sort -u
ls -d docs/tasks/[0-9]*/ 2>/dev/null
```

Any number in both lists is a breakdown to retire. Follow **Retiring a finished breakdown** in
`.claude/skills/roadmap-task-breakdown/SKILL.md` — that is the one copy of the procedure; do not
restate it here. The `## As built` bullets it asks for come from the work you are about to commit,
which is why this runs now and not later.

The retirement is its own commit (`docs(roadmap): record NN as built and retire its breakdown`),
never folded into the feature commits.

Skip silently when the two lists do not overlap. Skip when `docs/` does not exist.

## 4. Split into commits

Group the diff by **unit of intent**, not by file or by folder. One commit = one thing a reader
would want to revert or cherry-pick on its own.

Split when:
- two changes have unrelated reasons (a bugfix and a new doc)
- one change is a refactor and the other is behaviour
- one change is generated/config noise (`.gitignore`, lockfile) unrelated to the feature

Don't split when:
- a change and its tests, types or docs land together — those are **one** commit
- splitting would leave a commit that doesn't build or makes no sense alone

Stage per commit with `git add <paths>`; use `git add -p` when one file carries two intents.
Never `git add -A` blindly. Commit each group immediately — no approval step, no plan preview.

## 5. Message format

```
<type>(<scope>): <subject>
```

- **Subject line only. Never a body, never a footer.** No `Co-Authored-By`, no "generated with"
  trailer, no mention of Claude or AI.
- `type`: `feat` `fix` `docs` `refactor` `test` `chore` `perf`
- `scope`: optional. The package (`api`, `web`) or top-level area (`skill`, `roadmap`,
  `characters`, `socket-capture`). Omit it when the change spans several.
- `subject`: imperative, lowercase, no trailing period, ≤ 72 chars. Say what changed, not which
  files. "add the character snapshot endpoint" — not "update 4 files".

Match the existing history: `git log --format='%s' -20`.

## 6. Report

List the commits you made, one line each (`<sha> <subject>`). **Do not push** — that's the user's
call. Do not create a branch or a PR unless asked.
