---
name: roadmap-plan-item
description: Grill an idea into a roadmap item, an exploration, or a ditched record under docs/. Use when the user proposes a feature, says "add this to the roadmap", wants an idea stress-tested before committing to it, or asks to record why something was rejected.
---

# Plan a roadmap item

The planning is the deliverable. The doc is a receipt — keep it short.

## How to talk

Short and plain. The user reads every word, so every extra word costs them.

- Short sentences. One idea each. Cut any sentence that only sets up the next one.
- Plain words over jargon. Say "the parsing code" not "the anti-corruption layer". If a term
  like *aggregate* or *port* is the real name of the thing, use it once and say what it means
  in four words.
- Lead with the point. No "before questions", no "that reframes X", no recapping what you just
  read. State the finding, then stop.
- Findings: one line each, max 3 lines. `file:line` beats describing the file.
- Questions: 2 lines of setup, max. Options get one short sentence, not a paragraph.
- No praise, no filler ("great question", "you're right that"), no summarising your own answer.

Aim for a third of what feels natural. When a section runs long, delete — don't compress.

## Flow

1. **No argument?** Ask what the idea is. Nothing else happens first.
2. **Ditched check.** Read `docs/ditched/README.md` and `docs/explorations/README.md` (tables only).
   If the idea matches a ditched doc or a `ruled out` verdict, open that doc, state the reason, and
   ask whether to proceed anyway. Stop if the answer is no.
3. **Grill.** Invoke the `grill-me` skill. One question at a time, each with a recommended answer.
   Explore the repo instead of asking anything the repo can answer. Nothing is a hard gate — surface
   conflicts (notably the read-only rule in `docs/explorations/README.md`, and `CLAUDE.md`
   non-negotiables) and let the user decide.
4. **Ask the outcome**, with a recommendation: **roadmap** · **exploration** · **ditch**.
5. **Write** per the template below, then run `/roadmap-sync` to regenerate the affected table.

Read only what the grill actually touches. `grep` the metadata headers to learn the number space
and dependency graph; open full docs on demand. Do not preload `architecture-api.md`,
`architecture-web.md`, `gotchas.md` or `naming.md` — open them only if the item is API- or
web-shaped.

## Numbering

Each folder has its own sequence. New doc takes the next free number in its folder, zero-padded.
**Numbers are permanent IDs. Never renumber, never reuse.** Filename is `NN-kebab-slug.md`.

## Template — roadmap and exploration

```markdown
# NN — Title

**Depends on:** 01, 02 · **Status:** not-started · **Estimate:** 8

## Context
- Why this exists and why now.

## Technical Details:
- **Back-end** — …
- **Database** — …

### Technical References:
- …

## Blockers:
- …
```

Caps, enforced:

| Section | Cap |
|---|---|
| Context | 2000 chars total |
| Technical Details | 10 bullets |
| Technical References | 15 bullets |
| Blockers | no cap — but every bullet must cite a concrete repo reference (file, table, field, doc number) that justifies it |
| Findings (exploration only) | 1000 chars |

Bullets only, no prose paragraphs. Every bullet is a decision or a fact; anything that is neither
gets cut. Prefix Technical Details bullets with the area in bold (`**Back-end**`, `**Front-end**`,
`**Database**`, `**Dependencies**`, `**Seeders**`).

Differences by folder:

- **Roadmap** (`docs/roadmap/`) — header uses `**Status:**` with one of `not-started`,
  `in-progress`, `parked`, `done`. New items are `not-started`. `Depends on` lists roadmap numbers,
  or `—`.
- **Exploration** (`docs/explorations/`) — header uses `**Verdict:**` instead of Status
  (`viable, verified` · `viable, not yet spiked` · `blocked` · `ruled out`), and the doc gains a
  final `## Findings` section (≤1000 chars) holding what the research established, so the knowledge
  survives even if the idea never ships. Cross-folder deps are prefixed `R` (`R14` = roadmap 14).

Never restate a dependency as a Blockers bullet — the header already says it. Blockers are the real
unknowns.

## Template — ditched

`docs/ditched/NN-kebab-slug.md`:

```markdown
# NN — Title

**Ditched:** YYYY-MM-DD · **Estimate:** 6

## Idea
<= 500 chars.

## Why not
- Concrete repo references, same rule as Blockers.
```

No `Depends on`, no Status. Ditched items have no queue position.

## README regeneration

**Run `/roadmap-sync`.** Never hand-patch a table — every one of them is derived from the docs'
metadata headers, and a hand-edited row is drift that `make check-fast` will fail on.

Two consequences for how the doc is written, because the table is generated from it:

- The `# NN — Title` line **is** the table's Idea/Item cell. Write it as the line you want to read
  in the table, not as a filename.
- `Depends on`, `Status`/`Verdict` and `Estimate` in the header are the only inputs. A dependency
  that is not a real number, or an estimate that is not a number, fails the check.

Then update the prose above the table if the new item changes what to pick up next.

## Revival

If an idea in `docs/ditched/` is picked up again and the user proceeds, **delete the ditched doc**
once the roadmap or exploration doc is written, then run `/roadmap-sync` — the row goes with it. Do
not leave a pointer behind and do not renumber the remaining ditched docs.
