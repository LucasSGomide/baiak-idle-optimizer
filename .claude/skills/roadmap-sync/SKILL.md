---
name: roadmap-sync
description: Recompute every derived status and table under docs/ — task checkboxes into roadmap statuses, roadmap statuses into Ready/Blocked/Parked/Done ordering — and retire finished breakdowns. Use after finishing a task, after ticking acceptance criteria, after adding or parking a roadmap item, when `make roadmap-check` fails, or when the user asks what to pick up next.
---

# Sync the roadmap

`docs/roadmap/README.md` is the source of truth for what to pick up next. It is only true if it was
regenerated after the last change — so this skill is what runs after any change to a doc under
`docs/`.

**`scripts/roadmap_sync.py` does the computing. Do not do it by hand.** Counting checkboxes,
deriving statuses, sorting sections and rewriting five kinds of table are deterministic. Your job is
the three things the script deliberately refuses to do: tick a checkbox, write `## As built`, and
update the hand-written prose.

```
make roadmap-sync     # write
make roadmap-check    # verify freshness — in `make check-fast`, and in the pre-commit hook
```

## What the script derives

| From | To |
|---|---|
| `- [x]` counts in `docs/tasks/*/[0-9]*.md` | each task's status |
| all tasks' statuses | the roadmap doc's `**Status:**` — written back into the header |
| `**Depends on:**` + every item's status | Ready · Blocked · Parked · Done |
| every doc's metadata header | all five tables |

Ready means every dependency is `done`. Blocked is derived on every run and never stored — an item
moves out of Blocked the moment its last dependency ships, with no edit to that item's doc.

A `parked` item keeps its status even with a breakdown open; parking is a decision, not a count.

## Flow

1. **Run `make roadmap-sync`.** Read its output — every line is `status`, `wrote`, `problem` or
   `retire`.
2. **Handle each `problem` line.** They are real inconsistencies, not noise:
   - *depends on NN, which does not exist* — a typo or a retired number. Fix the header.
   - *done, but NN is not* — either the dependency shipped and nobody synced, or the item was marked
     done early. Ask.
   - *done, but `docs/tasks/NN-slug/` still exists* — retire it, see below.
   - *estimate is not a number* / *no metadata header* — fix the doc.
3. **Retire every breakdown the script lists under `retire`.**
4. **Re-run `make roadmap-sync`** until it reports no problems.
5. **Refresh the prose above the roadmap table** — see below. This is the part only you can do.
6. **Report** — what flipped, what became Ready, what was retired. Short.

Never hand-edit a generated table. If a table looks wrong, the doc header it came from is wrong.

## Ticking checkboxes is not this skill's job

Acceptance criteria are ticked by whoever did the work, as part of doing it — `/api-feature`,
`/web-feature`, or the agent that implemented the task. They know what they proved; a counting
script does not. This skill runs **after** that and only reads what is already ticked.

If asked to sync and criteria are visibly satisfied but unticked, say so and stop. Do not tick them
on someone else's behalf.

## Retiring a finished breakdown

A task folder is scaffolding for work in flight. Once the item is `done` it is a second, staler copy
of what the code already says — so it goes, and the part worth keeping moves onto the roadmap doc.

1. Read the task files. Add or extend `## As built` on the roadmap doc, **above `## Blockers:`**
   when one exists. Bullets only.
2. `git rm -r docs/tasks/NN-slug/`.
3. Re-run `make roadmap-sync` — the tables and the "Items … are `done`" line fix themselves.

**`## As built` is what the breakdown learned that the plan did not** — a decision that came out
differently, a constraint nobody saw, a test that had to be shaped a certain way. Not a summary,
not a list of files. If a bullet would still be true had the work never happened, cut it. An item
that taught nothing gets one line saying so.

Never retire a breakdown whose item is not `done`. Ticked checkboxes are sacred, and so is an open
folder.

## The prose above the table

The paragraphs above `## Ready` are hand-written and the script never touches them. They carry what
the table cannot: **why** the next item is next. The table sorts by estimate, and estimate is not
priority.

Update them when the sync changed something they describe:

- An item flipped to `done` — replace its "is next" paragraph with one line on what it unblocked,
  or delete it if it said nothing more.
- An item became Ready — say what makes it startable now, if it is not obvious.
- **Next up:** must name an item that is actually in **Ready**. If it names a `done` item, it is
  stale.

Cut ruthlessly. Every line here is read on every visit. A paragraph about work that shipped two
items ago is noise — the roadmap doc's `## As built` is where that lives.

## Rules

- The script is the only thing that writes a table. You write prose and `## As built`.
- Never tick, untick, or edit an acceptance criterion.
- Never renumber anything. Numbers are permanent IDs in every folder.
- `make roadmap-check` failing is drift, never a reason to edit the expected output.
