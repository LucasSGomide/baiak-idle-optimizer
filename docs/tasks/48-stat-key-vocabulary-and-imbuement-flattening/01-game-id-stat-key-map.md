# 01 — Explicit `gameId → statKey` map

**Roadmap:** [48](../../roadmap/48-stat-key-vocabulary-and-imbuement-flattening.md) · **Scope:** back-end · **Depends on:** —

## Context
- `statKeyFromAttributeName` camel-cases a rolled attribute's *display name*, so `Crit Damage`
  becomes `critDamage` while talents and item stats spell the same thing `critDmg`. Nothing sums the
  two spellings.
- 14 of the 32 rolled attributes are worth zero to every scorer as a result: `critDamage`,
  `attackSpeed`, `spellDamage`, `defense`, `maxMana`, `mpRegen`, `frenzy`, `onslaught` and all six
  `protect*` keys.
- The display name is not an identifier. `game_id` is, and `rarity_attribute` already keys on it.
  Deriving a key from a label is what let the spellings diverge silently.
- This slice settles the vocabulary. Sibling tasks 02 (weighting) and 03 (imbuements) both assume
  the keys it names.
- Measured cost of the defect: a paladin's largest crit-damage source is invisible to every total
  the app computes (roadmap 38 gap B).
- Old `snapshot_stat` rows are deliberately **not** corrected — fix forward only. Snapshots dedupe on
  `buildHash`, so a character's stats stay wrong until its build changes, not until its next
  snapshot. Do not add a backfill.

## Technical details
- **Back-end** — replace `statKeyFromAttributeName`'s camel-casing with an explicit
  `gameId → statKey` map. The attribute's *display name* is not an identifier; its `game_id` is, and
  `rarity_attribute` already keys on it.
- **Back-end** — the map is the item's real deliverable and every one of the 32 entries is a
  decision. Entries that collide with an existing `FLAT_WEIGHTS` spelling take that spelling
  (`critDamage` → `critDmg`); entries with no counterpart at all (`frenzy`, `onslaught`) still get a
  key here, and task 02 decides what happens to them in scoring.
- **Back-end** — an unmapped `game_id` must not fall back to camel-casing. Log and skip, so a new
  seeded attribute surfaces as missing instead of inventing a fifteenth dead key (non-negotiable #6:
  `new Logger(...)`, structured context, no `console.*`).
- **Database** — none. No schema change, no migration, no seeder change; the reference data is
  already correct and complete.
- **Front-end** — none.
- **Docs** — strike through the collision list recorded as open under *Crit damage multiplier* in
  `docs/knowledge-base/stat-weights.md`.

## Acceptance criteria
- [ ] `(unit)` a `Crit Damage` rolled attribute flattens to `critDmg`, the same key talents and item
      stats use
- [ ] `(unit)` each of the 13 other colliding attributes (`attackSpeed`, `spellDamage`, `defense`,
      `maxMana`, `mpRegen`, `frenzy`, `onslaught`, six `protect*`) flattens to its decided key
- [ ] `(unit)` flattening an attribute whose `game_id` is not in the map emits no stat entry and logs
      once with the `game_id` in structured context
- [ ] `(unit)` `statKeyFromAttributeName` no longer exists and no key is derived from a display name
- [ ] `(integration)` every `game_id` in the seeded `rarity_attribute` table (32 rows) resolves to a
      mapped stat key
- [ ] `(unit)` the map and the aggregate import no Drizzle schema (gotcha #3)

## References
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:287` —
  `statKeyFromAttributeName`, the camel-caser being replaced.
- `packages/api/src/domain/aggregate/character-snapshot.aggregate.ts:215` —
  `addRarityAttributeContributions`, the path that consumes the map.
- `packages/api/src/domain/value-object/objective-weighting.vo.ts:73` — `FLAT_WEIGHTS`, the spelling
  the map's right-hand side must match.
- `rarity_attribute` — 32 rows, `game_id` / `name` / `per_level`; the map's left-hand side.
- `docs/knowledge-base/wiki/01-tiers-raridade.md:46` — Crit Damage +1.5%/level, and that a crit is
  +50% base.
- `docs/knowledge-base/stat-weights.md` — *Crit damage multiplier*, where the collision was found.
- `docs/roadmap/40-build-model-and-stat-registry.md:74` — the `stat_key` registry that supersedes
  this map; keep the map in one place so 40 can lift it wholesale.
- `docs/architecture-api.md`, `docs/naming.md`, `docs/gotchas.md` #3 and #6.

## Implement with
`/api-feature`
