# 01 — Move the four into docs/knowledge-base/

**Roadmap:** [45](../../roadmap/45-knowledge-base-folder-consolidation.md) · **Scope:** docs · **Depends on:** —

## Context
- The repo root still carries the pre-application layout: `wiki/`, `builds/`, `measurements/` and
  `party.md` sit beside `packages/`, `docs/`, `scripts/` and `tools/`. Nine top-level entries for
  two things.
- `docs/knowledge-base.md` already describes all four as one thing. This task puts the files where
  the doc says they are, and that file becomes `docs/knowledge-base/README.md`.
- **Not a delete.** The knowledge base is the only record of decisions the app cannot yet render.
  Deletion lives in `docs/explorations/06-retire-the-markdown-folders.md` and its blockers still
  hold. Every file that moves keeps its content.
- This is the only task that moves a file. Tasks 02–04 repoint the citations that live outside the
  moved folders; between this task and those, external references point at the old paths.

## Technical details
- **Docs** — `wiki/` → `docs/knowledge-base/wiki/`, `builds/` → `docs/knowledge-base/builds/`,
  `party.md` → `docs/knowledge-base/party.md`. Use `git mv` so history follows.
- **Docs** — `docs/knowledge-base.md` becomes `docs/knowledge-base/README.md`. Its relative links
  move a level again: `../party.md` becomes `party.md`, `../measurements/` resolves inside the
  folder. Every link in it must be re-resolved, not adjusted by eye.
- **Docs** — `measurements/` is **not** moved wholesale. Only `2026-08-01-ab-stat-weights.md` moves,
  to `docs/knowledge-base/stat-weights.md`; `measurements/README.md` folds into the knowledge-base
  README, and the folder goes. It has no other contents.
- **Docs** — the Layout table's `measurements/` row is replaced by the folded-in content: the five
  "Reading them" bullets and the append-never-rewrite rule survive the fold, since they are the only
  record of how a capture report is read.
- **Docs** — links **inside** the moved files are re-resolved here: `builds/*.md` cite
  `../measurements/...` and `../wiki/...`, `party.md` cites `./builds/` and `./measurements/`,
  `wiki/10-hunts-e-monstros.md` cites `../measurements/`.
- **Docs** — several files cite `measurements/2026-07-25-glooth-baseline.md`, which **no longer
  exists** (`party.md:30`, `wiki/10-hunts-e-monstros.md:124`, `builds/rp-165-glass-cannon-dps.md:16`,
  `builds/rp-183-divine-hybrid-spear-shield.md:17,135`). Do not rewrite a dangling link into a new
  dangling path — drop the link and keep the prose and the number.
- **Docs** — 164 `wiki/` references across 68 files and 31 `builds/` references across 20. Many are
  bare citations (`wiki/04`, `wiki/08`) rather than markdown links, so a blind find-and-replace on
  `wiki/` will corrupt prose. Rewrite by resolving each, not by regex.

## Acceptance criteria
- [ ] `(manual)` `wiki/`, `builds/`, `measurements/` and `party.md` no longer exist at the repo
      root, and `git log --follow` on one file from each shows history across the move
- [ ] `(manual)` `docs/knowledge-base/README.md` exists, `docs/knowledge-base.md` does not, and the
      README carries all five "Reading them" bullets and the append-never-rewrite rule from
      `measurements/README.md`
- [ ] `(manual)` `docs/knowledge-base/stat-weights.md` is byte-identical to the old
      `measurements/2026-08-01-ab-stat-weights.md`
- [ ] `(manual)` every relative link in `docs/knowledge-base/README.md` resolves — check each with
      `test -e`, not by eye
- [ ] `(manual)` every relative link inside `docs/knowledge-base/**` resolves, except that no link
      to `2026-07-25-glooth-baseline.md` survives anywhere
- [ ] `(manual)` `make check-fast` passes

## References
- `docs/knowledge-base.md` — created by roadmap 30; becomes the moved folder's README.
- `measurements/README.md` — folded into that README, not deleted outright.
- `docs/explorations/06-retire-the-markdown-folders.md` — the deletion item this must not pre-empt.
- `tools/socket-capture/` is deliberately out of scope; exploration 06 routes it to
  `scripts/socket-capture/`.

## Implement with
Plain edits — no skill.
