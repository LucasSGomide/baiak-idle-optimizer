# 07 — Rotation analysis

**Depends on:** 02, 04, 06, 22 · **Status:** not-started · **Estimate:** 8

## Context
- The Helper casts spells from a configured rotation, and until now nothing measured whether that
  rotation is any good. `fx.cd` carries every cast with its words, cooldown and GCD, so what
  actually fired can be compared against what was configured, per character and per context. This is
  the only capability that can prove a spell is being wasted rather than argued about.

## Technical Details:
- **Back-end** — cast-event analysis over `cast_event` from doc 04: casts per spell, uptime, GCD
  occupancy, idle gaps, and casts that fired below their configured `minMobs`.
- **Back-end** — damage attribution per spell: join `cast_event` to the `combat_event` rows that
  follow it within the cast window to get damage per cast and damage per second of cooldown.
- **Back-end** — rotation *planning*: given a `TargetContext` and a snapshot's stat vector, order the
  available spells by damage per GCD against that target's resistances.
- **Back-end** — measured attack speed from `fx.atk` intervals, cross-checked against the
  `attackSpeedPct` total in `snapshot_stat` — a direct validation of the stat model.
- **Database** — `rotation_stat(capture_id, character_id, spell_id, casts, gcd_ms_total,
  damage_attributed, avg_damage_per_cast)`, materialized at ingest.
- **Database** — `snapshot_rotation(snapshot_id, slot, spell_id, min_mobs)` from `characters.list`.
- **Front-end** — rotation panel: configured vs fired, per-spell damage share, wasted GCD, and a
  recommended ordering for the selected context.
- **Front-end** — composition surfaces (Hunt Run Planner, Boss Run Planner), moved here from doc 06:
  pure layout over the capability features, holding no logic of their own. This is the first planner,
  so it is the first point at which there is anything to compose.
- **Dependencies** — none beyond doc 04.
- **Seeders** — spells must be seeded (doc 02 blocker).

### Technical References:
- `fx.cd` shape: `{slot, words, cd, group, gcd}` — `slot` is the party-member index, identical to
  `fx.atk.memberId`.
- Verified join: `exura sio` (slot 1) = 576 casts exactly matched `combatlog.healOther`;
  `exura gran san` (slot 0) = 18 matched `healSelf`.
- Observed rotation, capture 1: paladin `exori dir san` 1,004 · `exevo mas san` 864 · `exori con`
  695 · `exori gran con` 387 · `utori san` 206; druid `adori mas flam` 955 · `exura sio` 824 ·
  `exori flam` 517 · `exori gran tera` 493 · `exevo gran mas tera` 459 · `exevo gran mas frigo` 396.
- `group: "attack"` with `gcd: 2000` — the attack-group cooldown that Sorcerer `Momentum` procs
  against (18% chance on auto-attack to cut 2s off every spell cooldown).
- Measured auto-attack interval: 1606.43 ms, non-integer — usable to verify attack-speed maths.
- `characters.list` returns the configured rotation with `minMobs` per slot, plus the Helper config.
- Spell words are the join key to the `spell` table and must match the wire string exactly.
- `item.augments` boosts named spells (e.g. `moonlight nectar` gives `+6 dmg` to ten specific
  spells) — rotation and gear interact here.
- Rune casts (`adori mas flam`) consume charges and gold; cost per cast belongs in this analysis.

## Blockers:
- ~~Doc 02 — the `spell` table does not exist yet.~~ Now owned by
  [doc 22](22-seed-spells.md), which is a hard dependency rather than a note: `docs/knowledge-base/wiki/07-magias.md` must
  be extracted with the exact `words` strings before any of this item can be built.
- Damage attribution from cast to hit is inference, not a wire fact; the attribution window needs
  validating against a capture where only one spell was active.
