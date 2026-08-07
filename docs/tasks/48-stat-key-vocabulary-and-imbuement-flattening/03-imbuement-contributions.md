# 03 — Imbuement contributions under `StatSource.IMBUEMENT`

**Roadmap:** [48](../../roadmap/48-stat-key-vocabulary-and-imbuement-flattening.md) · **Scope:** back-end · **Depends on:** 01

## Context
- `flatten()` emits no imbuement entries because its doc comment says their values "are not seeded
  yet". They are: all 66 `imbuement` rows carry `effect_key` and `value`, and `strike:powerful` →
  `critDmg` 40 is in the database now. This is a code assumption outliving its fact, not missing
  data.
- The concrete cost: a paladin's largest crit-damage source, +40%, is invisible to every total the
  app computes (roadmap 38 gap B).
- `StatSource.IMBUEMENT` already exists in the vocabulary and was reserved for exactly this.
- Old `snapshot_stat` rows are deliberately **not** corrected — fix forward only. Snapshots dedupe on
  `buildHash` (`character-snapshot.aggregate.ts:159`), so an unchanged build never produces a new
  row. Any query summing `critDmg` across snapshots taken either side of this item mixes two
  vocabularies; if that becomes a problem the fix is a re-flatten CLI, not in scope here.
- Open risk to note, not to solve: turning imbuements on adds `critDmg` from a third source, and
  `StatVector` sums sources additively. Additive stacking is consistent with one measured data point
  only (druid 1.50 + 0.02 against 1.518). Roadmap 40 carries the proof.

## Technical details
- **Back-end** — implement `addImbuementContributions` in `character-snapshot.aggregate.ts`,
  mirroring the rarity-attribute path, under `StatSource.IMBUEMENT` — the source already exists in
  the vocabulary and was reserved for this.
- **Back-end** — imbuement `value` is per tier, and the row *is* the tier (`strike:basic`,
  `strike:intricate`, `strike:powerful` are three rows). No tier arithmetic; join on the row the
  snapshot recorded.
- **Back-end** — an imbuement `effect_key` with no stat-key counterpart is logged and skipped, same
  rule as task 01's unmapped `game_id`.
- **Back-end** — `msRemaining` stays outside the build hash
  (`character-snapshot.aggregate.ts:33`). An expired imbuement is a build question, not a flattening
  one, and is out of scope here.
- **Back-end** — delete `flatten()`'s doc comment asserting imbuement values are unseeded.
- **Database** — none. No schema change, no migration, no seeder change; the reference data is
  already correct and complete.
- **Front-end** — none.
- **Docs** — strike through the open +40% Strike note under *Crit damage multiplier* in
  `docs/knowledge-base/stat-weights.md`.

## Acceptance criteria
- [ ] `(unit)` a snapshot carrying `strike:powerful` flattens to `critDmg` 40 under
      `StatSource.IMBUEMENT`
- [ ] `(unit)` `strike:basic` and `strike:intricate` flatten to 5 and 15 — the recorded row's own
      `value`, with no tier multiplication
- [ ] `(unit)` an imbuement whose `effect_key` has no stat-key counterpart emits no entry and logs
      once with the key in structured context
- [ ] `(unit)` `buildHash` is unchanged by `msRemaining` alone (regression on
      `character-snapshot.aggregate.ts:33`)
- [ ] `(integration)` flattening a snapshot against the seeded `imbuement` table writes
      `snapshot_stat` rows with source `IMBUEMENT`
- [ ] `(unit)` imbuement values sum additively with the rarity-attribute and talent contributions to
      the same key
- [ ] `(unit)` the aggregate imports no Drizzle schema (gotcha #3)

## References
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:177` — `flatten()`'s doc
  comment asserting imbuement values are unseeded. The claim to delete.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:215` —
  `addRarityAttributeContributions`, the path the imbuement one mirrors.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:159` — `buildHash` dedupe, why
  old rows stay wrong.
- `packages/api/src/domain/value-object/stat-source.enum.ts` — `IMBUEMENT`, reserved and unused.
- `imbuement` — 66 rows, all carrying `effect_key` and `value`; `strike:powerful` → `critDmg` 40.
- `docs/knowledge-base/wiki/03-imbuements.md:37` — the Strike tier table, 5 / 15 / 40.
- `docs/knowledge-base/stat-weights.md` — *Crit damage multiplier*, where the defect was found.
- `docs/architecture-api.md`, `docs/gotchas.md` #2, #3 and #6.

## Implement with
`/api-feature`
