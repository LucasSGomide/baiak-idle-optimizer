# 02 — Retire the artefact and its producer

**Roadmap:** [31](../../roadmap/31-remove-resist-conflict-audit-table.md) · **Scope:** back-end · **Depends on:** 01

## Context
- With the API no longer reading `data/resist-table-conflicts.json` (task 01), the file and the code
  that writes it are dead weight and can go.
- `scripts/extract_catalog.py:346-352` records only keys present in `BASE` and **absent** from
  `OVERRIDE`; a changed *value* is never flagged. The one class of divergence it detects is exactly
  the class the 2026-07-25 Glooth capture settled, and all 60 rows carry the same value, `100`.
- The wiki's ⚠️ section stays: the bestiary display-convention test and the "throw the element and
  read the wire" method are the evidence. Only the row pointing at the deleted file goes.
- Roadmap 02 line 27 asked to "keep `resist-table-conflicts.json` as a seeded audit table". That
  item is `done`; this supersedes that decision rather than editing its record.

## Technical details
- **Data** — delete `data/resist-table-conflicts.json`.
- **Scripts** — drop the `disagree` computation and the fifth `write_text` in
  `scripts/extract_catalog.py:342-365`, plus `resist_conflicts=` from the stderr summary.
- **Docs** — delete the `data/resist-table-conflicts.json` row from the file table at
  `docs/knowledge-base/wiki/10-hunts-e-monstros.md:25`. Keep the ⚠️ section: the bestiary
  display-convention test and the "throw the element and read the wire" method are the evidence, not
  the artefact.

## Acceptance criteria
- [ ] `(manual)` `data/resist-table-conflicts.json` is gone and no file in the repo references it
      (`grep -r resist-table-conflicts` and `grep -ri resist_conflict` come back empty outside
      `migrations/0006_resist_conflict.sql`)
- [ ] `(manual)` re-running `scripts/extract_catalog.py` writes four files, not five, and its stderr
      summary carries no `resist_conflicts=` counter
- [ ] `(manual)` the other four extracted artefacts are byte-identical to their committed versions
      after the re-run
- [ ] `(manual)` `docs/knowledge-base/wiki/10-hunts-e-monstros.md` has no row for the deleted file
      and still carries the ⚠️ section on the display convention and the wire-reading method
- [ ] `(integration)` `make check` is green with the file absent — the seeders never look for it

## References
- `scripts/extract_catalog.py:342-365` — where the file is produced.
- `docs/knowledge-base/wiki/10-hunts-e-monstros.md:25,72-128` — the file table and the investigation.
- `docs/roadmap/02-reference-data-ingest.md:27` — the decision this supersedes.

## Implement with
`/api-feature`
