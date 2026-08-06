# 03 — Repoint the two skills that write into the moved folders

**Roadmap:** [45](../../roadmap/45-knowledge-base-folder-consolidation.md) · **Scope:** docs · **Depends on:** 01

## Context
- `tibia-idle-build` and `baiak-wiki-scrape` do not merely cite the moved folders — they **write**
  into them. A skill left pointing at a deleted path silently recreates it at the root, undoing the
  move on the next invocation.
- This is the break `characters/` caused in the `character-snapshot` skill: the folder moved, the
  skill did not, and it wrote a new one beside it.
- Independent of tasks 02 and 04; any order.

## Technical details
- **Skills** — `.claude/skills/tibia-idle-build/SKILL.md:8,90,115` writes
  `builds/<voc>-<level>-<concept>.md` and must be repointed, or it writes into a deleted folder.
  `baiak-wiki-scrape` writes into `wiki/` and needs the same treatment.
- **Skills** — `tibia-idle-build/SKILL.md` is the heaviest single referrer in the repo (13 lines),
  and also cites `party.md` and `measurements/`. Its supporting files carry paths too:
  `scripts/buildcode.py`, `scripts/nodes.json`, `reference/build-file-template.md`.
- **Skills** — `.claude/skills/baiak-wiki-scrape/SKILL.md:122` routes measured numbers to
  `measurements/`, which this item deletes. Point it at `docs/knowledge-base/` and its
  `stat-weights.md` record instead.
- **Skills** — skill paths are written from the repo root, not relative to the skill file, except
  where the existing text already uses `../../../`. Preserve whichever form each line uses and
  re-resolve it; do not normalise one into the other.
- **Docs** — many citations are bare (`wiki/04`, `wiki/08`) rather than markdown links, so a blind
  find-and-replace will corrupt prose. Rewrite by resolving each, not by regex.

## Acceptance criteria
- [x] `(manual)` `git grep -nE '(wiki|builds|measurements)/' -- .claude/skills` returns no
      root-relative path to a folder that no longer exists
- [x] `(manual)` `git grep -n 'party\.md' -- .claude/skills` returns no reference to a root-level
      `party.md`
- [x] `(manual)` `tibia-idle-build/SKILL.md` writes new build files to
      `docs/knowledge-base/builds/<voc>-<level>-<concept>.md` at all three of its write instructions
- [x] `(manual)` `baiak-wiki-scrape/SKILL.md` writes scraped pages into `docs/knowledge-base/wiki/`
      and no longer routes measured numbers to `measurements/`
- [x] `(manual)` every relative path in the two SKILL.md files resolves from that file's own
      location — check each with `test -e`
- [x] `(manual)` `python3 .claude/skills/tibia-idle-build/scripts/buildcode.py selftest` passes

## References
- `.claude/skills/tibia-idle-build/SKILL.md`, `.claude/skills/baiak-wiki-scrape/SKILL.md` — the two
  skills that *write* into the moved folders.
- `.claude/skills/tibia-idle-build/reference/build-file-template.md` — the template naming the
  output path.
- `docs/knowledge-base/README.md` (task 01) — the layout the skills must agree with.

## Implement with
Plain edits — no skill.
