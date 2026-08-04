# 02 — Extract the knowledge base into docs/knowledge-base.md

**Roadmap:** [30](../../roadmap/30-docs-and-ci-revamp.md) · **Scope:** docs · **Depends on:** —

## Context
- The root `README.md` predates the application: all 84 lines describe the knowledge base and never
  mention `packages/`, `make dev`, Postgres or the front-end.
- Moving that half out first means task 03 is a rewrite of what remains, not a
  delete-and-rewrite-in-one — the diff stays readable and nothing is silently dropped.
- `CLAUDE.md`'s "Two things live in this repo" is the split this mirrors: knowledge base in one
  doc, application in the README.

## Technical details
- **Docs** — create `docs/knowledge-base.md` holding the knowledge-base half verbatim where
  possible: the Layout table rows for `wiki/`, `data/`, `api/`, `scripts/`,
  `tools/socket-capture/`, `party.md`, `builds/`, `measurements/`; the "Where things belong"
  paragraph; "Three script locations, three different jobs"; the python command block; the six
  "ground rules learned the hard way"; the "Current state" pointer to `party.md`.
- **Docs** — drop the `roadmap.md` row from the Layout table. That file was deleted in `5a7858d`;
  its replacement is `docs/roadmap/`.
- **Docs** — relative links must be rewritten for the new depth: `./party.md` becomes `../party.md`,
  `wiki/04` stays a bare reference, `tools/socket-capture/README.md` becomes
  `../tools/socket-capture/README.md`.
- **Docs** — `wiki/` stays a pure content folder. Do **not** add a README inside it describing its
  own siblings.
- **Docs** — the root `README.md` is left alone by this task beyond whatever is needed to keep it
  valid; task 03 rewrites it. Do not leave a dangling half-document.

## Acceptance criteria
- [x] `(manual)` `docs/knowledge-base.md` exists and contains all six ground rules, the Layout
      table and every python command from the old README
- [x] `(manual)` no `roadmap.md` row survives in the Layout table, and `git grep -n "roadmap\.md"`
      returns no reference to the deleted root file
- [x] `(manual)` every relative link in `docs/knowledge-base.md` resolves from `docs/` — check each
      with `test -e`
- [x] `(manual)` `wiki/README.md` does not exist
- [x] `(manual)` `make check-fast` passes (`api-format-check` covers markdown formatting)

## References
- `README.md` — the source of the content being moved; lines 9–85.
- `CLAUDE.md` — "Two things live in this repo" framing this split mirrors.
- `measurements/README.md`, `tools/socket-capture/README.md` — existing docs the new file links
  rather than restates.

## Implement with
Plain edits — no skill.
