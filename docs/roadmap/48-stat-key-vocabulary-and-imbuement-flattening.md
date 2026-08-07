# 48 — Reconcile the stat-key vocabulary and switch imbuement flattening on

**Depends on:** — · **Status:** done · **Estimate:** 3

## Context
- **14 of the 32 rolled attributes are worth zero to every scorer.** `statKeyFromAttributeName`
  camel-cases the attribute's display name, so `Crit Damage` becomes `critDamage` while talents and
  item stats spell the same thing `critDmg`. Nothing sums the two, and `objective-weighting.vo.ts`
  knows only the second. Same for `attackSpeed`, `spellDamage`, `defense`, `maxMana`, `mpRegen`,
  `frenzy`, `onslaught` and all six `protect*` keys.
- **Imbuements contribute nothing, and the reason is stale.** `flatten()` emits no imbuement entries
  because their values "are not seeded yet". They are: all 66 `imbuement` rows carry `effect_key`
  and `value`, and `strike:powerful` → `critDmg` 40 is in the database now. This is a code
  assumption outliving its fact, not missing data.
- Found by roadmap 38 gap B, which set out to explain why a paladin appeared to crit 1.5× harder
  than a druid. Two of the three candidate causes were these defects. The measured cost is concrete:
  the paladin's largest crit-damage source, +40%, is invisible to every total the app computes.
- **Roadmap 40 already names this** — its blocker "the stat-key vocabulary has no single source"
  and its `stat_key` registry are the full fix. 40 is estimate 8, not started, and gated on a whole
  build model. This item is the subset that is wrong *today*, shipped ahead of it, and it deletes
  two of 40's four blockers.
- Not a measurement item. Nothing here needs a capture, a run or a snapshot.

## Technical Details:
- **Back-end** — replace `statKeyFromAttributeName`'s camel-casing with an explicit
  `gameId → statKey` map. The attribute's *display name* is not an identifier; its `game_id` is, and
  `rarity_attribute` already keys on it. Deriving a key from a label is what let two spellings
  diverge silently.
- **Back-end** — the map is the item's real deliverable and every one of the 32 entries is a
  decision. Where a rolled attribute has no counterpart in `FLAT_WEIGHTS` at all (`frenzy`,
  `onslaught`), the answer is a weight, not a rename — and an unweighted key must be visible as
  unweighted rather than silently scoring zero.
- **Back-end** — `protect*` against `absorb_*`: `objective-weighting.vo.ts:elementOf` matches
  `absorb_fire` and `absorb.fire` but not `protectFire`, so the six rolled protections are unpriced
  while the talent-sourced ones are priced. One spelling wins; the other becomes an alias.
- **Back-end** — implement `addImbuementContributions` in `character-snapshot.aggregate.ts`,
  mirroring the rarity-attribute path, under `StatSource.IMBUEMENT` — the source already exists in
  the vocabulary and was reserved for this.
- **Back-end** — imbuement `value` is per tier, and the row *is* the tier (`strike:basic`,
  `strike:intricate`, `strike:powerful` are three rows). No tier arithmetic; join on the row the
  snapshot recorded.
- **Back-end** — `msRemaining` stays outside the build hash (`character-snapshot.aggregate.ts:33`).
  An expired imbuement is a build question, not a flattening one, and is out of scope here.
- **Database** — none. No schema change, no migration, no seeder change; the reference data is
  already correct and complete.
- **Front-end** — none.
- **Docs** — `docs/knowledge-base/stat-weights.md` *Crit damage multiplier* records the collision
  list and the +40% Strike as open; both get struck through when this lands.

### Technical References:
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:287` —
  `statKeyFromAttributeName`, the camel-caser being replaced.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:177` — `flatten()`'s doc
  comment asserting imbuement values are unseeded. The claim to delete.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:215` —
  `addRarityAttributeContributions`, the path the imbuement one mirrors.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts:73` — `FLAT_WEIGHTS`, and
  `elementOf` at :107 which is why `protectFire` scores zero and `absorb_fire` does not.
- `packages/api/src/domain/value-object/stat-source.enum.ts` — `IMBUEMENT`, reserved and unused.
- `rarity_attribute` — 32 rows, `game_id` / `name` / `per_level`; the map's left-hand side.
- `imbuement` — 66 rows, all carrying `effect_key` and `value`; `strike:powerful` → `critDmg` 40.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:46` — Crit Damage +1.5%/level, and that a crit is
  +50% base.
- `docs/knowledge-base/wiki/03-imbuements.md:37` — the Strike tier table, 5 / 15 / 40.
- `docs/knowledge-base/stat-weights.md` — *Crit damage multiplier*, where both defects were found.
- `docs/roadmap/40-build-model-and-stat-registry.md:74` — the blocker this item discharges, and the
  `stat_key` registry that supersedes the map.

## As built
- **`frenzy` was a rename, not a missing weight.** The plan grouped it with `onslaught` as having no
  counterpart, and `wiki/01-tiers-raridade.md:49` says otherwise — "adds to the same place as Attack
  Speed". It maps to `attackSpeedPct` and inherits that weight, which removes half of the
  no-measured-weight blocker without measuring anything.
- **The talent vocabulary won, and that reached further than the roadmap's list.** Choosing
  `talent_node_effect.effect_key` as the right-hand side made `Max HP` → `hpPct` (not `maxHp`),
  `Spell Healing` → `spellHealPct` and `Weapon Attack` → `atkPct`. Those three were *not* in the 14
  dead keys — they scored non-zero under an alias, so they summed with nothing. A key can be priced
  and still be wrong.
- **`mpRegenPct` is a fifteenth dead key the roadmap did not name**, and two talents already emit it.
  Left unpriced on purpose alongside `onslaught`, and now reported rather than silent.
- **`Protect All` needed expansion, not just a rename.** It maps to `absorb_all`, so the rarity path
  had to call `expandEffectKey` like the talent path does. Without that it would have stayed one key
  standing for six and priced once.
- **Strike carries a second effect the roadmap's `effect_key` + `value` framing missed.**
  `bonus_effect_key` / `bonus_value` are populated on the 3 Strike rows — `critChance` +5, flat
  across tiers. Flattening only `effect_key` would have left a seeded contribution invisible, which
  is the defect the item opens with. Agreed and included.
- **"An unweighted key must be visible" needed a new distinction, not a new weight.** A calibrated 0
  and an absent weight both score nothing; `scoreStatDelta` now reports `unweighted` separately from
  `calibrated`, asked across all objectives rather than one — `lifeLeech` being unpriced *for DPS* is
  just what an objective means.
- **Two spellings outside this item's scope are still unreconciled**, both belonging to roadmap 40:
  `item_attr`'s `bonus.critChance` against `critChance`, and imbuement skill keys (`melee`,
  `distance`) against `skills.melee`. They now surface as `unweighted` instead of scoring zero in
  silence, which is how they were found.

## Blockers:
- **Old `snapshot_stat` rows are deliberately not corrected.** Decided: fix forward only. The catch
  is that snapshots dedupe on `buildHash` (`character-snapshot.aggregate.ts:159`), so an unchanged
  build never produces a new row — a character's stats stay wrong until its build changes, not until
  its next snapshot. Any query summing `critDmg` across snapshots taken either side of this item
  mixes two vocabularies. If that becomes a problem, the fix is a re-flatten CLI over the stored
  snapshots; the build data itself is untouched either way, because stats are derived.
- **`frenzy` and `onslaught` have no measured weight and no obvious flat one.** `Onslaught` is a
  fatal-blow proc worth +60% (`wiki/01-tiers-raridade.md:47`), and `combat_event.fatal` exists but
  is `false` on all 72 loaded captures — so the log either does not mark it or the party has none.
  Guessing a weight here would repeat the mistake roadmap 32 was opened to correct.
- **Which keys combine multiplicatively is still unproven outside protections.** Roadmap 40 carries
  this. Turning imbuements on adds `critDmg` from a third source, and `StatVector` sums sources
  additively; if crit damage does not stack additively, the total will be wrong in a new way. The
  measurement in `stat-weights.md` is consistent with additive (druid 1.50 + 0.02 against 1.518
  measured) on one data point only.
